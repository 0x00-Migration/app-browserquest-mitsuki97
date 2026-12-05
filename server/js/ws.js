var cls = require("./lib/class"),
    http = require("http"),
    WebSocketServer = require("ws").WebSocketServer,
    Utils = require("./utils"),
    _ = require("underscore"),
    BISON = require("bison"),
    WS = {},
    useBison = false;

module.exports = WS;

var Server = cls.Class.extend({
    init: function(port) {
        this.port = port;
        this._connections = {};
    },
    onConnect: function(callback) { this.connection_callback = callback; },
    onError: function(callback) { this.error_callback = callback; },
    forEachConnection: function(callback) { _.each(this._connections, callback); },
    addConnection: function(connection) { this._connections[connection.id] = connection; },
    removeConnection: function(id) { delete this._connections[id]; },
    getConnection: function(id) { return this._connections[id]; }
});

var Connection = cls.Class.extend({
    init: function(id, connection, server) {
        this._connection = connection;
        this._server = server;
        this.id = id;
    },
    onClose: function(callback) { this.close_callback = callback; },
    listen: function(callback) { this.listen_callback = callback; },
    send: function(message) {
        var data = useBison ? BISON.encode(message) : JSON.stringify(message);
        this.sendUTF8(data);
    },
    sendUTF8: function(data) { this._connection.send(data); },
    close: function(logError) {
        if (typeof log !== "undefined" && log.info) log.info("Closing connection. Error: " + logError);
        this._connection.close();
    }
});

WS.MultiVersionWebsocketServer = Server.extend({
    init: function(port) {
        var self = this;
        this._super(port);
        this._counter = 0;
        this._httpServer = http.createServer(function(request, response) {
            if (new URL(request.url, "http://localhost").pathname === "/status" && self.status_callback) {
                response.writeHead(200, { "content-type": "application/json" });
                response.end(self.status_callback());
                return;
            }
            response.writeHead(404);
            response.end();
        });
        this._httpServer.on("error", function(error) {
            if (self.error_callback) self.error_callback(error);
        });
        this._httpServer.listen(port, function() {
            if (typeof log !== "undefined" && log.info) log.info("Server is listening on port " + port);
        });
        this._wsServer = new WebSocketServer({ server: this._httpServer });
        this._wsServer.on("connection", function(socket) {
            var connection = new WS.worlizeWebSocketConnection(self._createId(), socket, self);
            self.addConnection(connection);
            if (self.connection_callback) self.connection_callback(connection);
        });
        this._wsServer.on("error", function(error) {
            if (self.error_callback) self.error_callback(error);
        });
    },
    _createId: function() { return "5" + Utils.random(99) + "" + (this._counter++); },
    broadcast: function(message) { this.forEachConnection(function(connection) { connection.send(message); }); },
    onRequestStatus: function(callback) { this.status_callback = callback; }
});

WS.worlizeWebSocketConnection = Connection.extend({
    init: function(id, connection, server) {
        var self = this;
        this._super(id, connection, server);
        connection.on("message", function(message) {
            if (!self.listen_callback) return;
            var text = message && message.data !== undefined ? message.data : message;
            if (Buffer.isBuffer(text)) text = text.toString("utf8");
            // The Dopame WebSocket bridge may deliver non-JSON control frames
            // (binary/ArrayBuffer ping, empty frames). They are not game
            // messages; ignore them instead of dropping the player's connection.
            if (typeof text !== "string") text = String(text);
            if (text.length === 0 || text === "ping" || text === "pong") return;
            var parsed;
            try {
                parsed = useBison ? BISON.decode(text) : JSON.parse(text);
            } catch (error) {
                log.debug("Ignoring non-JSON WebSocket frame: " + text.slice(0, 80));
                return;
            }
            try {
                self.listen_callback(parsed);
            } catch (error) {
                // A single malformed game message must not take down the whole
                // server (an uncaught exception here used to crash the app).
                log.error("Error handling WebSocket message: " + (error && error.message ? error.message : error));
            }
        });
        connection.on("close", function() {
            self._server.removeConnection(self.id);
            if (self.close_callback) self.close_callback();
        });
    }
});
