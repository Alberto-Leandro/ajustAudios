const { contextBridge, dialog } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  showSaveDialog: (options) => dialog.showSaveDialog(null, options),
  showOpenDialog: (options) => dialog.showOpenDialog(null, options),
});
