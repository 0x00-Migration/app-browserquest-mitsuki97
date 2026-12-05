import { chdir } from "node:process"
import { createRequire } from "node:module"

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
require("./server/js/main.js")
