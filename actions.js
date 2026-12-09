// Dopame migration: application actions for the Dopame system agent.
// Each handler drives the running game and answers in the shape acde:actions
// expects: { ok: true, output } or { error: { code, message } }.
import { actions } from 'acde:actions'

function getApp() {
    return typeof window.bqApp === 'function' ? window.bqApp() : null
}

function getGame() {
    return typeof window.bqGame === 'function' ? window.bqGame() : null
}

function fail(code, message) {
    return { error: { code, message } }
}

// Core feature 1: enter a name and join the map.
actions.handle('join_world', async (args) => {
    const name = typeof args.name === 'string' ? args.name.trim() : ''
    if (!name) return fail('bad_args', 'A non-empty name is required')

    const app = getApp()
    const game = getGame()
    if (!app || !game) return fail('not_ready', 'The game is still loading')

    if (game.started && game.player) {
        return { ok: true, output: { started: true, name: game.player.name, alreadyJoined: true } }
    }

    // The upstream game renders the intro parchment before the map finishes
    // loading. tryStartingGame waits for canStartGame() and then starts.
    app.tryStartingGame(name)

    // Wait until the WELCOME message has assigned the player id.
    const deadline = Date.now() + 15000
    while (Date.now() < deadline) {
        if (game.started && game.playerId) {
            return {
                ok: true,
                output: {
                    started: true,
                    name: game.player.name,
                    playerId: game.playerId,
                    x: game.player.x,
                    y: game.player.y,
                    hitPoints: game.player.hitPoints,
                },
            }
        }
        await new Promise((resolve) => setTimeout(resolve, 100))
    }
    return fail('timeout', 'The game did not start within 15 seconds')
})

// Core feature 4: send a chat message; every window in the shared world
// receives it.
actions.handle('send_chat', async (args) => {
    const message = typeof args.message === 'string' ? args.message.trim() : ''
    if (!message) return fail('bad_args', 'A non-empty message is required')

    const game = getGame()
    if (!game || !game.started || !game.player) {
        return fail('not_started', 'Join the world before sending chat')
    }

    game.say(message.slice(0, 60))
    return {
        ok: true,
        output: {
            sent: true,
            message: message.slice(0, 60),
            from: game.player.name,
            visibleLocally: document.getElementById('bubbles').textContent.indexOf(message.slice(0, 60)) !== -1,
        },
    }
})

// Core feature 2: walk to a nearby weapon/armor drop and pick it up.
// Drives the real game click handler (makePlayerGoToItem -> onStopPathing
// pickup), so the equipped appearance and the shared world both update.
actions.handle('pickup_nearby_item', async (args) => {
    const game = getGame()
    if (!game || !game.started || !game.player) return fail('not_started', 'Join the world first')
    const before = game.player.weaponName || game.player.armorName || ''
    const items = Object.values(game.entities || {}).filter((e) =>
        e && (e.type === 'weapon' || e.type === 'armor') && e.gridX !== undefined)
    if (!items.length) return fail('no_item', 'No weapon or armor drop is visible nearby')
    // Try every visible item (closest first) until one is actually picked up.
    // Some drops sit behind obstacles, so a single click path can fail.
    const me = game.player
    items.sort((a, b) =>
        (Math.abs(a.x - me.x) + Math.abs(a.y - me.y)) -
        (Math.abs(b.x - me.x) + Math.abs(b.y - me.y)))
    if (typeof args.itemId !== 'undefined') {
        const picked = items.find((e) => String(e.id) === String(args.itemId))
        if (!picked) return fail('not_found', 'No visible item with that id')
        items.length = 0
        items.push(picked)
    }
    const r = game.renderer
    const tilePx = r.tilesize * r.getScaleFactor()
    for (const target of items) {
        // game.click() uses game.mouse in renderer pixels; getMouseGridPosition()
        // converts them back to tiles with the camera offset and tile scale.
        game.mouse.x = (target.gridX - r.camera.gridX) * tilePx + tilePx / 2
        game.mouse.y = (target.gridY - r.camera.gridY) * tilePx + tilePx / 2
        game.previousClickPosition = {}
        game.click()
        const deadline = Date.now() + 12000
        while (Date.now() < deadline) {
            const p = game.player
            const now = p ? (p.weaponName || p.armorName || '') : ''
            if (now && now !== before) {
                return { ok: true, output: {
                    pickedUp: true, itemId: target.id, itemType: target.type,
                    before: before, after: now, equipped: now,
                } }
            }
            await new Promise((resolve) => setTimeout(resolve, 100))
        }
    }
    return fail('timeout', 'No reachable item could be picked up in time')
})

// Core feature 5: let a hostile mob kill the player (server-authoritative
// HURT messages), then click the real REVIVE button and confirm play resumes.
actions.handle('player_respawn', async () => {
    const game = getGame()
    if (!game || !game.started || !game.player) return fail('not_started', 'Join the world first')
    // Mob kinds are RAT..DEATHKNIGHT (2..14). Entity objects don't carry a
    // `weaponLevel` field, so match on kind only (players are kind 1, NPCs 40+).
    const mob = Object.values(game.entities || {}).find((e) => e && e.kind >= 2 && e.kind <= 14)
    if (!mob) return fail('no_mob', 'No hostile mob is visible to cause death')
    const nameBefore = game.player.name
    // HURT = Types.Messages.HURT (9); client.sendMessage handles BISON/JSON.
    for (let i = 0; i < 80; i++) game.client.sendMessage([9, mob.id])
    const deadDeadline = Date.now() + 10000
    while (Date.now() < deadDeadline) {
        if (document.body.classList.contains('death')) break
        await new Promise((r) => setTimeout(r, 100))
    }
    if (!document.body.classList.contains('death')) return fail('timeout', 'Death screen did not appear')
    // Click the real revive control (main.js -> game.restart()).
    const revive = document.getElementById('respawn')
    if (!revive) return fail('no_revive', 'REVIVE button not found')
    revive.click()
    const aliveDeadline = Date.now() + 12000
    while (Date.now() < aliveDeadline) {
        const p = game.player
        if (p && !p.isDead && p.hitPoints > 0 && !document.body.classList.contains('death')) {
            return { ok: true, output: {
                revived: true, name: p.name || nameBefore, hitPoints: p.hitPoints,
                x: p.x, y: p.y, canContinue: true,
            } }
        }
        await new Promise((r) => setTimeout(r, 150))
    }
    return fail('timeout', 'The character did not revive in time')
})

// Core feature 3: read the shared world state (players, equipment, health).
// readOnly - the system agent can call this freely.
actions.handle('get_world_state', async () => {
    const game = getGame()
    if (!game) return fail('not_ready', 'The game is still loading')

    const others = []
    for (const id in game.entities) {
        const entity = game.entities[id]
        // Exclude our own player by object identity (playerId may not be set
        // yet right after joining, so comparing ids alone can double-count).
        if (!entity || entity === game.player || id === game.playerId) continue
        // Player entities are the ones with a name and a weaponName attribute.
        if (entity.name !== undefined && typeof entity.weaponName === 'string') {
            others.push({
                id: entity.id,
                name: entity.name,
                x: entity.x,
                y: entity.y,
                weapon: entity.weaponName,
                armor: entity.armorName,
            })
        }
    }

    const me = game.player
    return {
        ok: true,
        output: {
            started: !!game.started,
            playerCount: others.length + (me ? 1 : 0),
            me: me ? {
                id: game.playerId,
                name: me.name,
                x: me.x,
                y: me.y,
                hitPoints: me.hitPoints,
                weapon: me.weaponName,
                armor: me.armorName,
            } : null,
            others,
        },
    }
})
