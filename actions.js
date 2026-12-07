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
