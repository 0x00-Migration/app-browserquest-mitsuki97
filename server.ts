import { chdir } from "node:process"
import { createRequire } from "node:module"
import fs from "node:fs"
import net from "node:net"
import path from "node:path"

// The legacy BrowserQuest modules expect a process-wide logger and a global
// underscore. In the browser underscore is a global script; under Bun/Node it
// is a CommonJS module, so without this the shared gametypes.js `_.indexOf`
// calls throw. Properties.getArmorLevel()/getWeaponLevel() swallow that error
// and return undefined, which makes Formulas.hp() produce NaN and serializes
// as null over the wire — every new character then dies on spawn.
const require = createRequire(import.meta.url)
globalThis._ = require("underscore")

globalThis.log = {
  info: console.log.bind(console),
  error: console.error.bind(console),
  debug: console.debug.bind(console),
}

// The legacy BrowserQuest server reads its config and map relative to its own directory.
chdir(import.meta.dir)

// ---------------------------------------------------------------------------
// One shared world for every window of the app.
//
// On Dopame OS a window app gets one backend process per window: `lifetime`
// cannot make the windows share one (an acdes session keeps one backend per
// window). BrowserQuest is a multiplayer game, so two windows with their own
// server would be two separate worlds: the players never see each other and
// chat does not cross. The windows do share the app's data directory, and a
// unix socket there is reachable from every window's backend (it is a
// filesystem object, not a namespaced one), so the first backend hosts the game
// on a socket in the data directory and every window's backend forwards its
// page's connection to it.
// ---------------------------------------------------------------------------

const dataDir = process.env.ACDE_APP_DATA || import.meta.dir
const sharedSocket = path.join(dataDir, "world.sock")
const lockFile = path.join(dataDir, "world.lock")
const configFile = path.join(dataDir, "world-config.json")
const port = Number(process.env.PORT || 3000)

function tryConnect(timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = net.connect(sharedSocket)
    let settled = false
    const done = (ok) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolve(ok)
    }
    socket.setTimeout(timeoutMs)
    socket.once("connect", () => done(true))
    socket.once("timeout", () => done(false))
    socket.once("error", () => done(false))
  })
}

async function waitForWorld(deadlineMs) {
  const until = Date.now() + deadlineMs
  while (Date.now() < until) {
    if (await tryConnect()) return true
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  return false
}

function readLockPid() {
  try {
    const pid = Number(fs.readFileSync(lockFile, "utf8").trim())
    return Number.isFinite(pid) && pid > 0 ? pid : null
  } catch {
    return null
  }
}

function pidAlive(pid) {
  if (pid === null) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return error.code === "EPERM"
  }
}

// A lock file with O_EXCL decides which backend hosts the game. A lock left by
// a backend that died is taken over only once its process is gone.
function takeLeadership() {
  try {
    const fd = fs.openSync(lockFile, "wx")
    fs.writeSync(fd, String(process.pid))
    fs.closeSync(fd)
    return true
  } catch (error) {
    if (error.code !== "EEXIST") return false
    const holder = readLockPid()
    if (pidAlive(holder)) return false
    // Stale lock: the backend that wrote it is gone.
    try {
      fs.unlinkSync(lockFile)
    } catch {}
    try {
      const fd = fs.openSync(lockFile, "wx")
      fs.writeSync(fd, String(process.pid))
      fs.closeSync(fd)
      return true
    } catch {
      return false
    }
  }
}

function dropLeadership() {
  if (readLockPid() !== process.pid) return
  try {
    fs.unlinkSync(lockFile)
  } catch {}
}

// The window's page connects to this backend's port; forward every connection
// to the one shared game server and pipe the bytes both ways.
function serveGateway(onClosed) {
  const gateway = net.createServer((client) => {
    const upstream = net.connect(sharedSocket)
    let open = false
    const cleanup = () => {
      client.destroy()
      upstream.destroy()
    }
    upstream.once("connect", () => {
      open = true
      client.pipe(upstream)
      upstream.pipe(client)
    })
    client.on("error", cleanup)
    upstream.on("error", () => {
      cleanup()
    })
    client.once("close", cleanup)
    void open
  })
  gateway.on("error", (error) => log.error("gateway: " + error.message))
  gateway.on("close", () => onClosed && onClosed())
  gateway.listen(port, () => log.info("gateway listening on " + port))
  return gateway
}

async function start() {
  // Follow a world that already runs.
  if (await waitForWorld(2000)) {
    log.info("joining the shared world at " + sharedSocket)
    serveGateway()
    return
  }

  if (takeLeadership()) {
    // Host the game on the shared socket. A stale file from a dead backend
    // would make the bind fail, so remove it first.
    try {
      fs.unlinkSync(sharedSocket)
    } catch {}

    const config = JSON.parse(
      fs.readFileSync(path.join(import.meta.dir, "server", "config.json"), "utf8"),
    )
    // `port` doubles as the listen path in server/js/ws.js, and the preload
    // passes a string path straight through, so the game listens on the shared
    // unix socket instead of a per-window TCP port.
    config.port = sharedSocket
    config.map_filepath = path.join(import.meta.dir, "server", "maps", "world_server.json")
    fs.writeFileSync(configFile, JSON.stringify(config))
    process.argv[2] = configFile

    log.info("hosting the shared world at " + sharedSocket)
    // The page connects at once, so the gateway opens first; it forwards to the
    // world socket, which answers as soon as the game server binds.
    serveGateway(() => dropLeadership())
    require("./server/js/main.js")
    return
  }

  // Another backend is hosting: wait for its socket and forward to it.
  log.info("another window hosts the world; waiting for " + sharedSocket)
  if (!(await waitForWorld(30000))) {
    log.error("no shared world appeared; this window cannot reach the game")
  }
  serveGateway()
}

process.on("exit", dropLeadership)
for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => {
    dropLeadership()
    process.exit(0)
  })
}

await start()
