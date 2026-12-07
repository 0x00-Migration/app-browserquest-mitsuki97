# BrowserQuest for Dopame OS

BrowserQuest is a multiplayer browser game migrated from [mozilla/BrowserQuest](https://github.com/mozilla/BrowserQuest). The app packages its game client, Node/Bun WebSocket backend, shared protocol code, maps, sprites, and audio. It does not require a separately installed service or an internet connection for gameplay.

## Migration

- Upstream: https://github.com/mozilla/BrowserQuest
- Version: the upstream repository does not identify a numbered release; this migration uses its source snapshot recorded in the initial commit of this repository.
- License and attribution: see `BROWSERQUEST-LICENSE` and the upstream credits in the game.
- The Dopame adapter is `server.ts`. It starts the upstream server from the packaged `server/` and `shared/` directories.
- Background music is omitted because the upstream music tracks are not included in this source snapshot; gameplay sound effects remain available.
- The app has no database, external service, or optional Manager AI integration.

## Core acceptance checks

Run each check on a clean Dopame OS with only this app installed. Open the app from the desktop. App windows share storage, so use **create a new character** in a second game window when a different identity is needed.

1. **Join and move**
   - Enter a name in **Name your character** and select **Play**.
   - The character appears in the world. Click a reachable point on the map; the character walks toward that point.

2. **Get and equip gear**
   - Walk to a monster and click it to attack, or walk to a visible chest and click it.
   - Pick up the dropped item. The weapon or armor icon changes, and the character sprite changes when the item changes the equipped appearance.

3. **See another player move**
   - Select **Open another window** in the upper-right corner of the app. In the new window, select **create a new character**, enter a different name, and join the world.
   - Move either character. Both windows show the other character at its new position without refreshing.

4. **Send chat between players**
   - With both players in the world, press **Enter** in one window, type a short message, and submit it.
   - The message appears above the sender and in the other window.

5. **Respawn after death**
   - Leave one character near hostile monsters until its health reaches zero.
   - The death screen appears. Click the red **REVIVE** button; the character returns to the world and can move again.

## Build and check

The project uses Bun and acdev. Run `bun install --frozen-lockfile`, `bun run check`, and `bun run build`. The Linux GitHub Actions workflow runs the same check and build and uploads the package artifact.
