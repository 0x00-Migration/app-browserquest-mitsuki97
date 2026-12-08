# BrowserQuest for Dopame OS

BrowserQuest is a multiplayer browser game migrated from [mozilla/BrowserQuest](https://github.com/mozilla/BrowserQuest). The app packages its game client, Node/Bun WebSocket backend, shared protocol code, maps, sprites, and audio. It does not require a separately installed service or an internet connection for gameplay.

## Migration

- Upstream: https://github.com/mozilla/BrowserQuest
- Version: the upstream repository does not identify a numbered release; this migration uses its source snapshot recorded in the initial commit of this repository.
- License and attribution: see `BROWSERQUEST-LICENSE` and the upstream credits in the game.
- The Dopame adapter is `server.ts`. It starts the upstream server from the packaged `server/` and `shared/` directories.
- Background music is omitted because the upstream music tracks are not included in this source snapshot; gameplay sound effects remain available.

## What was changed (patches / commits)

| Commit | Change |
|---|---|
| `a965c24` | Initial Dopame migration: package client + backend, `acde.config.jsonc`, `server.ts` adapter. |
| `d8deb81` | CI CSS parser compatibility. |
| `66a42f6` | Dopame packaging and runtime fixes. |
| `47d1bf6` | Fix spawn death (`_`/logger injection, HP fallback), zone `ready()` timing, map bounds checks, non-JSON WebSocket frame robustness. |
| `5b96b14` | Add the "Open another window" request path. |
| `26ca125` | Multi-window fixes: one shared game world via a unix socket in the app data dir; chat and player counts broadcast to the whole world; movement/combat kept zone-scoped; chat bubble layer above the canvases; second window sized to 1024x768 so the character parchment is not hidden. |
| `fd8d5b6` | Add three system-agent actions (`join_world`, `get_world_state`, `send_chat`) with declarations, handlers and docs. |

There is no separate `patches/` directory — every change is an ordinary commit on `main`, listed above.

## Services and communication

- **All services are packaged**; nothing is installed on the host at runtime. The backend is `server.ts` running the upstream `server/js/main.js` under Bun.
- **Client → backend**: WebSocket to `ws://localhost:3000/`. acdev's `acde-listen.js` preload maps the declared `port: 3000` to a unix socket under `ACDE_APP_SOCKETS`.
- **Backend → client**: game state, spawns, movement, chat and population updates over the same WebSocket.
- **Multiple windows share one world**: Dopame OS starts one backend per window even with `multiple: true`. The first backend hosts the game on a unix socket (`world.sock`) in the shared app data directory; the others forward their port to it. Chat and population are broadcast to every player; movement/combat stay zone-scoped so a window never receives entities it has not spawned.
- No database, no external service, no separately installed dependency.

## Install and how to play

On a clean Dopame OS, install only this package (for example with `acdev install`, or through the desktop's normal package install). Then open **BrowserQuest** from the app launcher. The backend starts automatically with the first window.

- Enter a name and select **Play** to join.
- Click the map to walk; click a monster or chest to fight / loot.
- Press **Enter** for chat; type a message and press **Enter** again to send.
- Select **Open another window** at the top right for a second character. Game windows share storage, so use **create a new character** in the second window to get a different identity.

## Core acceptance checks

Run each check on a clean Dopame OS with only this app installed. Open the app from the desktop. Steps are written as "do this → see that" for an evaluation agent to follow.

1. **Join and move**
   - Enter a name in **Name your character** and select **Play**.
   - See: the character appears in the world. Click a reachable point on the map; the character walks toward that point.

2. **Get and equip gear**
   - Walk to a monster and click it to attack, or walk to a visible chest and click it; then click the dropped item.
   - See: the weapon or armor icon changes, and the character sprite changes when the item changes the equipped appearance.

3. **See another player move**
   - Select **Open another window** in the upper-right corner. In the new window select **create a new character**, enter a different name, and join the world; then move either character.
   - See: both windows show the other character at its new position without refreshing, and both show "2 players in your instance".

4. **Send chat between players**
   - With both players in the world, press **Enter** in one window, type a short message, and press **Enter** again.
   - See: the message appears above the sender and in the other window.

5. **Respawn after death**
   - Leave one character near hostile monsters until its health reaches zero.
   - See: the death screen appears. Click the red **REVIVE** button; the character returns to the world and can move again.

## New features (Dopame-only)

- **Open another window** button in the app: opens a second game window using `acde:open` with `newWindow: true`. Config declares `multiple: true`, `open: ["browserquest"]` and the `new-game-window` request so the two windows route correctly.
- **One shared world across windows**: despite one backend per window, a unix socket in the shared app data directory makes every window see the same players, chat and population.
- **System-agent actions** (see below).

## System agent (总管)

### 能调用 — declared actions

The app declares three actions in `acde.config.jsonc`; handlers live in `actions.js` and are registered with `acde:actions`. Test locally with `acdev action browserquest <name> '<json>' --session vm`.

| Action | Core feature it covers | Test data | Expected result |
|---|---|---|---|
| `join_world` | #1 Enter a name, join the map | `{"name":"AgentHero"}` | `{"ok":true,"output":{"started":true,"name":"AgentHero","playerId":<n>,"hitPoints":80,"x":<n>,"y":<n>}}` — a live character appears in the world |
| `get_world_state` | #3 Two windows see each other | `{}` | `{"ok":true,"output":{"started":true,"playerCount":<n>,"me":{...},"others":[{name,x,y,weapon,armor},...]}}` — read-only; lists every other player in the shared world |
| `send_chat` | #4 Chat reaches both windows | `{"message":"HelloFromAgent"}` | `{"ok":true,"output":{"sent":true,"from":"AgentHero","message":"HelloFromAgent"}}` — a chat bubble appears in every window of the shared world |

Notes:
- `join_world` and `send_chat` are marked `risky` (they change game state); `get_world_state` is `readOnly`.
- All three were verified in a Dopame guest with `acdev action ... --session vm`.
- The three local windows share one game world through a unix socket, so state read from one window reflects all players.
- Actions are registered only when the page has finished loading; calling one early returns `{"error":{"code":"not_ready",...}}` (the agent opens the app automatically and can retry).

### 能操作 — page semantics

The character name field (`Name your character`), the **Play** button, the chat input, the death screen and the red **REVIVE** button are native HTML controls with visible text, so the agent can read them from the semantic tree and operate them by name.

## Known differences and limitations

- Background music is absent (upstream tracks are not in the source snapshot); sound effects work.
- Dopame windows share one `localStorage` slot with a single character record. A second window therefore shows "Load your character" with the first character's name; use **create a new character** to create a different identity. Closing and reopening keeps the last saved character.
- `acdev push` only overlays a build for development; use the normal package install path when verifying persistence across restarts.

## AI tools

This migration and the fixes above were developed with DeepSeek Harness (DeepSeek Hy / Hy4 / minimax model routes). Earlier commits in the repository were made before this session; their individual tool usage is not recorded here.

## Build and check

The project uses Bun and acdev. Run `bun install --frozen-lockfile`, `bun run check`, and `bun run build`. The Linux GitHub Actions workflow runs the same check and build and uploads the package artifact.
