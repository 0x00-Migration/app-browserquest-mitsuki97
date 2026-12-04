
define([], function() {
    var config = {
        dev: { host: window.location.hostname, port: window.location.port || 3000, dispatcher: false },
        build: { host: window.location.hostname, port: window.location.port || 3000, dispatcher: false }
    };
    
    return config;
});
