/**
 * Electron Environment Detector
 * Detects if app is running in Electron and exposes safe APIs
 */

// Make sure we have a reliable way to detect Electron
window.isElectronApp = () => {
  // Check multiple indicators to be absolutely sure
  const hasElectronAPI = !!window.electronAPI;
  const hasProcess =
    typeof process !== "undefined" &&
    process.versions &&
    process.versions.electron;
  const hasNodeIntegration =
    typeof require === "function" &&
    typeof module !== "undefined" &&
    typeof __dirname !== "undefined";

  const isElectron = hasElectronAPI || hasProcess || hasNodeIntegration;
  console.log("[Electron Detector]", {
    hasElectronAPI,
    hasProcess,
    hasNodeIntegration,
    isElectron,
  });

  return isElectron;
};

// Expose electronAPI detection directly
window.getElectronAPI = () => {
  if (typeof window.electronAPI !== "undefined") {
    return window.electronAPI;
  }

  // If not available through preload, try to access via process
  if (typeof process !== "undefined" && process.electronAPI) {
    return process.electronAPI;
  }

  console.warn("[Electron Detector] electronAPI not available");
  return null;
};
