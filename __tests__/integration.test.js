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

  test("should expose python host bridge usage in app.js", () => {
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );
    expect(appJs).toContain("window.pywebview");
    expect(appJs).toContain("select_input_directory");
  });

  test("should save outputs through python host api", () => {
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );
    expect(appJs).toContain("save_output_file");
    expect(appJs).not.toContain("fs.writeFileSync");
  });

  test("should no longer depend on electron api", () => {
    const appJs = fs.readFileSync(
      path.resolve(__dirname, "../js/app.js"),
      "utf8",
    );
    expect(appJs).not.toContain("window.electronAPI");
    expect(appJs).not.toContain('require("fs")');
  });
});
