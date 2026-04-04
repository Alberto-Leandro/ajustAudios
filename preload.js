const { ipcRenderer } = require("electron");
const path = require("path");
const fs = require("fs");

console.log("Preload script loaded successfully");

// Since contextIsolation is false, we can directly assign to window
window.electronAPI = {
  showSaveDialog: async (options) =>
    ipcRenderer.invoke("show-save-dialog", options),
  showOpenDialog: async (options) =>
    ipcRenderer.invoke("show-open-dialog", options),

  // Get application directory paths
  getAppPaths: () => {
    const appDir = __dirname;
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

  // Log error to file
  logError: async (message) => {
    try {
      const appDir = __dirname;
      const logPath = path.join(appDir, "error.log");
      const timestamp = new Date().toISOString();
      const logEntry = `[${timestamp}] ${message}\n`;
      await fs.promises.appendFile(logPath, logEntry);
    } catch (err) {
      console.error("Failed to write error log:", err);
    }
  },
};
