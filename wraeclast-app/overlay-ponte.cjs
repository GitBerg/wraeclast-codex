const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("overlay", {
  send: (name, v) => ipcRenderer.send("overlay", name, v),
  on: (name, fn) => ["info", "paint", "toast", "prices-info", "prices-shot", "prices-marks", "prices-say"].includes(name) && ipcRenderer.on(name, (e, v) => fn(v)),
});
