const { contextBridge, ipcRenderer } = require('electron');
// Only these channels can be used from the pages.
const SEND = ['set-ignore', 'drag-start', 'drag-end', 'menu', 'menu-size', 'menu-action', 'menu-close'];
const RECV = ['cursor', 'claude-event', 'play', 'scene', 'bubble', 'demo', 'hello', 'drag-move', 'scale', 'opened-claude',
              'menu-open', 'menu-state', 'menu-closed'];
contextBridge.exposeInMainWorld('buddy', {
  setIgnore: v => ipcRenderer.send('set-ignore', v),
  dragStart: off => ipcRenderer.send('drag-start', off),
  dragEnd: () => ipcRenderer.send('drag-end'),
  menu: info => ipcRenderer.send('menu', info),
  send: (ch, d) => { if (SEND.includes(ch)) ipcRenderer.send(ch, d); },
  on: (ch, fn) => { if (RECV.includes(ch)) ipcRenderer.on(ch, (_e, d) => fn(d)); },
});
