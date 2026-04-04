const { contextBridge, dialog, ipcRenderer } = require("electron");
const path = require("path");
const fs = require("fs");

contextBridge.exposeInMainWorld("electronAPI", {
  showSaveDialog: (options) => dialog.showSaveDialog(null, options),
  showOpenDialog: (options) => dialog.showOpenDialog(null, options),

  // Get application directory paths
  getAppPaths: () => {
    const appDir = path.dirname(require.main.filename);
    return {
      appDir,
      entradaDir: path.join(appDir, "entrada"),
      saidaDir: path.join(appDir, "saida"),
    };
  },

  // Ensure directory exists and return the path
  ensureDir: (dirPath) => {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    return dirPath;
  },

  // Write file to filesystem
  writeFile: async (filePath, buffer) => {
    await fs.promises.writeFile(filePath, buffer);
    return filePath;
  },

  // Delete file from filesystem
  deleteFile: async (filePath) => {
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath);
    }
    return true;
  },
});
