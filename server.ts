import { chdir } from "node:process"
import { createRequire } from "node:module"

// The legacy server modules expect a process-wide logger.
globalThis.log = {
  info: console.log.bind(console),
  error: console.error.bind(console),
  debug: console.debug.bind(console),
}

// The legacy BrowserQuest server reads its config and map relative to its own directory.
chdir(import.meta.dir)
const require = createRequire(import.meta.url)
require("./server/js/main.js")
