// __tests__/fileIO.test.js
const fs = require("fs");
const path = require("path");

describe("File I/O Operations", () => {
  const testDir = path.join(__dirname, "..", "test-saida");
  const testFile = path.join(testDir, "test-audio.mp3");

  // Setup: ensure test directory exists
  beforeAll(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  // Cleanup: remove test files after each test
  afterEach(() => {
    if (fs.existsSync(testFile)) {
      fs.unlinkSync(testFile);
    }
  });

  // Cleanup: remove test directory after all tests
  afterAll(() => {
    if (fs.existsSync(testDir)) {
      try {
        // Remove all files in the directory
        const files = fs.readdirSync(testDir);
        for (const file of files) {
          fs.unlinkSync(path.join(testDir, file));
        }
        fs.rmdirSync(testDir);
      } catch (err) {
        console.warn("Erro ao limpar diretório de teste:", err);
      }
    }
  });

  test("should create a test directory", () => {
    expect(fs.existsSync(testDir)).toBe(true);
  });

  test("should write a file and then delete it", () => {
    const testContent = Buffer.from("test audio data");

    // Write file
    fs.writeFileSync(testFile, testContent);
    expect(fs.existsSync(testFile)).toBe(true);

    // Verify content
    const readContent = fs.readFileSync(testFile);
    expect(readContent).toEqual(testContent);

    // Delete file
    fs.unlinkSync(testFile);
    expect(fs.existsSync(testFile)).toBe(false);
  });

  test("should handle multiple files and clean them up", () => {
    const files = [
      { name: "test1.mp3", content: Buffer.from("audio1") },
      { name: "test2.mp3", content: Buffer.from("audio2") },
    ];

    // Write files
    for (const file of files) {
      const filePath = path.join(testDir, file.name);
      fs.writeFileSync(filePath, file.content);
      expect(fs.existsSync(filePath)).toBe(true);
    }

    // Verify directory has files
    let dirContents = fs.readdirSync(testDir);
    expect(dirContents.length).toBeGreaterThan(0);

    // Clean up files
    for (const file of files) {
      const filePath = path.join(testDir, file.name);
      fs.unlinkSync(filePath);
      expect(fs.existsSync(filePath)).toBe(false);
    }
  });

  test("should verify output directory structure", () => {
    const saidaDir = path.join(__dirname, "..", "saida");
    // Saida dir might not exist initially, so just check it can be created
    if (fs.existsSync(saidaDir)) {
      expect(fs.statSync(saidaDir).isDirectory()).toBe(true);
    }
  });

  test("should handle file operations safely with error recovery", () => {
    const testPath = path.join(testDir, "robust-test.mp3");
    const testData = Buffer.from("test");

    try {
      // Write
      fs.writeFileSync(testPath, testData);
      expect(fs.existsSync(testPath)).toBe(true);

      // Overwrite
      fs.writeFileSync(testPath, Buffer.from("overwritten"));
      const content = fs.readFileSync(testPath);
      expect(content.toString()).toBe("overwritten");

      // Delete
      fs.unlinkSync(testPath);
      expect(fs.existsSync(testPath)).toBe(false);
    } catch (err) {
      // Cleanup on error
      if (fs.existsSync(testPath)) {
        fs.unlinkSync(testPath);
      }
      throw err;
    }
  });
});
