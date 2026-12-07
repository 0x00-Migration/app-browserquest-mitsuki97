import { open } from 'acde:open'
import { window as self } from 'acde:window'

const status = document.querySelector('#new-window-status')

self.on('request', (request) => {
    if (request.kind === 'new-game-window') {
        status.textContent = 'New game window ready. Create a character to join the world.'
    }
})

document.querySelector('#new-window').addEventListener('click', () => {
    void open('browserquest', { kind: 'new-game-window' }, { parent: self.id, newWindow: true })
        .then(() => {
            status.textContent = 'Window request sent. Check the desktop window list for another game window.'
        })
        .catch((error) => {
            status.textContent = `Could not open another window: ${error.message}`
            console.error('Could not open another BrowserQuest window', error)
        })
})
