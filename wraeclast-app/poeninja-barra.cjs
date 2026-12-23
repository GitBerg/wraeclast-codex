const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("barra", {
  send: (k) => ["bring", "back", "reload", "close", "hello"].includes(k) && ipcRenderer.send(`ninja-${k}`),
  onState: (fn) => ipcRenderer.on("state", (e, s) => fn(s)),
});
