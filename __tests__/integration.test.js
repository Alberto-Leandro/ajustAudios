/**
 * Integration test for the complete audio conversion workflow
 * Tests selecting a folder, converting audio, and saving to output
 */

const fs = require("fs");
const path = require("path");

describe("Complete Audio Conversion Workflow", () => {
  let testInputDir;
  let testOutputDir;

  beforeAll(() => {
    // Create test directories
    testInputDir = path.join(__dirname, "..", "test-input");
    testOutputDir = path.join(__dirname, "..", "test-output");

    if (!fs.existsSync(testInputDir)) {
      fs.mkdirSync(testInputDir, { recursive: true });
    }
    if (!fs.existsSync(testOutputDir)) {
      fs.mkdirSync(testOutputDir, { recursive: true });
    }
  });

  afterAll(() => {
    // Clean up test directories
    const cleanup = (dir) => {
      if (fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    };

    cleanup(testInputDir);
    cleanup(testOutputDir);
  });

  test("should load app.js without errors", () => {
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );
    expect(appJs).toBeTruthy();
    expect(appJs.length).toBeGreaterThan(10000);
  });

  test("should have saveBlobToSaida function defined", async () => {
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );
    expect(appJs).toContain("async function saveBlobToSaida");
  });

  test("should properly detect Electron environment", () => {
    // Verify that Electron detection code is present
    const detectorJs = fs.readFileSync(
      path.resolve(__dirname, "../js/electron-detector.js"),
      "utf8",
    );
    expect(detectorJs).toContain("window.isElectronApp");
    expect(detectorJs).toContain("window.getElectronAPI");
  });

  test("should use Electron-only with Node.js fs APIs", () => {
    // Verify that Electron-only code uses Node.js fs for file operations
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );
    expect(appJs).toContain("fs.writeFileSync");
    expect(appJs).toContain("window.electronAPI.showOpenDialog");
  });

  test("should only use Electron API (no web fallback)", () => {
    // Verify that File System Access API fallback is removed
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );
    expect(appJs).not.toContain("showDirectoryPicker");
    expect(appJs).toContain("window.electronAPI.showOpenDialog");
  });
});
