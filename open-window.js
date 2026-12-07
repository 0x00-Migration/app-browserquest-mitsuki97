import { open } from 'acde:open'
import { window as self } from 'acde:window'

const status = document.querySelector('#new-window-status')

// Dopame OS opens a second window of an app at 800x600 when the request does
// not carry (or the session ignores) an explicit size. BrowserQuest hides its
// character-creation parchment at 800px wide (a mobile CSS breakpoint), so the
// second window shows a broken scroll. Ask the host for the same size as the
// first window, then let the page re-layout.
const GAME_WIDTH = 1024
const GAME_HEIGHT = 768

function matchMainWindowSize() {
    if (window.innerWidth >= GAME_WIDTH && window.innerHeight >= GAME_HEIGHT - 128) return
    try {
        self.setBounds({ width: GAME_WIDTH, height: GAME_HEIGHT })
    } catch (error) {
        console.warn('Could not resize the game window', error)
    }
}

self.on('request', (request) => {
    if (request.kind === 'new-game-window') {
        status.textContent = 'New game window ready. Create a character to join the world.'
        matchMainWindowSize()
    }
})

document.querySelector('#new-window').addEventListener('click', () => {
    void open('browserquest', { kind: 'new-game-window' }, { parent: self.id, newWindow: true, size: [GAME_WIDTH, GAME_HEIGHT] })
        .then(() => {
            status.textContent = 'Window request sent. Check the desktop window list for another game window.'
        })
        .catch((error) => {
            status.textContent = `Could not open another window: ${error.message}`
            console.error('Could not open another BrowserQuest window', error)
        })
})
