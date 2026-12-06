const { contextBridge, ipcRenderer } = require('electron');
// Only these channels can be used from the pages.
const SEND = ['set-ignore', 'drag-start', 'drag-end', 'menu', 'chat-send', 'chat-stop', 'chat-new', 'chat-hide', 'voice-listen', 'voice-stop', 'chat-speak-pref', 'speak-sapi', 'speak-stop'];
const RECV = ['cursor', 'claude-event', 'play', 'scene', 'bubble', 'demo', 'hello', 'drag-move', 'chat-state',
              'chat-delta', 'chat-tool', 'chat-done', 'voice-status', 'voice-result', 'chat-init'];
contextBridge.exposeInMainWorld('buddy', {
  setIgnore: v => ipcRenderer.send('set-ignore', v),
  dragStart: off => ipcRenderer.send('drag-start', off),
  dragEnd: () => ipcRenderer.send('drag-end'),
  menu: info => ipcRenderer.send('menu', info),
  send: (ch, d) => { if (SEND.includes(ch)) ipcRenderer.send(ch, d); },
  on: (ch, fn) => { if (RECV.includes(ch)) ipcRenderer.on(ch, (_e, d) => fn(d)); },
});
