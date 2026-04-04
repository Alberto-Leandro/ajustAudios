// __tests__/audioConversion.test.js
const fs = require("fs");
const path = require("path");

// Mock audio processing functions that would be in ajustador.js
const createMockAudioFunctions = () => {
  return {
    // Simulate analyzing an audio file and returning LUFS and peak values
    analyzeFile: async (file) => {
      return {
        lufs: -23.5,
        peak: -1.2,
      };
    },

    // Simulate adjusting audio and returning a blob
    adjustFile: async (file, targetLufs, targetPeak) => {
      // Create a minimal MP3-like buffer for testing
      // In real scenario, this would be actual audio processing
      const mockMp3Data = Buffer.from([
        0xff, 0xfb, 0x90, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
        0x00, 0x00, 0x00, 0x00,
      ]);
      return mockMp3Data;
    },
  };
};

describe("Audio Conversion and Export", () => {
  const testDir = path.join(__dirname, "..", "test-conversion");
  const conversionFile = path.join(testDir, "conversion-output.mp3");

  beforeAll(() => {
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Clean up conversion output file after each test
    if (fs.existsSync(conversionFile)) {
      try {
        fs.unlinkSync(conversionFile);
      } catch (err) {
        console.warn(`Failed to delete ${conversionFile}:`, err);
      }
    }
  });

  afterAll(() => {
    // Clean up entire test directory
    if (fs.existsSync(testDir)) {
      try {
        const files = fs.readdirSync(testDir);
        for (const file of files) {
          fs.unlinkSync(path.join(testDir, file));
        }
        fs.rmdirSync(testDir);
      } catch (err) {
        console.warn("Error cleaning up test directory:", err);
      }
    }
  });

  test("should successfully export converted audio file", async () => {
    const mockAudio = createMockAudioFunctions();

    // Simulate the conversion and export process
    const audioData = await mockAudio.adjustFile(null, -23, -1);

    // Write the converted audio to the output file
    fs.writeFileSync(conversionFile, audioData);

    // Verify the file was created
    expect(fs.existsSync(conversionFile)).toBe(true);

    // Verify file content
    const savedContent = fs.readFileSync(conversionFile);
    expect(savedContent.length).toBeGreaterThan(0);
    expect(savedContent[0]).toBe(audioData[0]);
  });

  test("should delete converted files after successful test", async () => {
    const mockAudio = createMockAudioFunctions();
    const audioData = await mockAudio.adjustFile(null, -23, -1);

    fs.writeFileSync(conversionFile, audioData);
    expect(fs.existsSync(conversionFile)).toBe(true);

    // Simulate cleanup that would happen after test
    fs.unlinkSync(conversionFile);

    // Verify deletion
    expect(fs.existsSync(conversionFile)).toBe(false);
  });

  test("should clean up even if conversion fails", () => {
    const testFailFile = path.join(testDir, "fail-output.mp3");

    try {
      // Write a file
      fs.writeFileSync(testFailFile, Buffer.from([0x00]));
      expect(fs.existsSync(testFailFile)).toBe(true);

      // Simulate error
      throw new Error("Conversion failed");
    } catch (err) {
      // Ensure cleanup happens even on error
      if (fs.existsSync(testFailFile)) {
        fs.unlinkSync(testFailFile);
      }
      expect(fs.existsSync(testFailFile)).toBe(false);
    }
  });

  test("should handle multiple concurrent conversions and clean them up", async () => {
    const mockAudio = createMockAudioFunctions();
    const files = [];

    // Create multiple test files
    for (let i = 0; i < 3; i++) {
      const filePath = path.join(testDir, `conversion-${i}.mp3`);
      files.push(filePath);
    }

    // Write files
    for (const file of files) {
      const audioData = await mockAudio.adjustFile(null, -23, -1);
      fs.writeFileSync(file, audioData);
      expect(fs.existsSync(file)).toBe(true);
    }

    // Verify all files exist
    const dirContents = fs.readdirSync(testDir);
    expect(dirContents.length).toBeGreaterThanOrEqual(3);

    // Clean up all files
    for (const file of files) {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
      expect(fs.existsSync(file)).toBe(false);
    }
  });

  test("should verify batch conversion creates files in correct directory", async () => {
    const mockAudio = createMockAudioFunctions();
    const batchDir = path.join(testDir, "batch-output");

    if (!fs.existsSync(batchDir)) {
      fs.mkdirSync(batchDir, { recursive: true });
    }

    // Simulate batch conversion
    const filenames = ["audio1", "audio2", "audio3"];
    for (const filename of filenames) {
      const audioData = await mockAudio.adjustFile(null, -23, -1);
      const outputFile = path.join(batchDir, `${filename}.mp3`);
      fs.writeFileSync(outputFile, audioData);
      expect(fs.existsSync(outputFile)).toBe(true);
    }

    // Verify directory contents
    const batchContents = fs.readdirSync(batchDir);
    expect(batchContents.length).toBe(3);

    // Clean up batch directory
    for (const file of batchContents) {
      fs.unlinkSync(path.join(batchDir, file));
    }
    fs.rmdirSync(batchDir);
    expect(fs.existsSync(batchDir)).toBe(false);
  });

  test("should properly name converted files", async () => {
    const mockAudio = createMockAudioFunctions();
    const audioData = await mockAudio.adjustFile(null, -23, -1);

    const filenames = ["podcast.mp3", "music.wav", "speech", "audio_final.mp3"];

    const createdFiles = [];
    for (const filename of filenames) {
      let outputName = filename;
      if (!/\.mp3$/i.test(outputName)) {
        outputName = outputName.replace(/\.[^.]+$/, "") + ".mp3";
      }

      const outputFile = path.join(testDir, outputName);
      fs.writeFileSync(outputFile, audioData);
      createdFiles.push(outputFile);

      expect(outputName).toMatch(/\.mp3$/i);
      expect(fs.existsSync(outputFile)).toBe(true);
    }

    // Clean up
    for (const file of createdFiles) {
      fs.unlinkSync(file);
      expect(fs.existsSync(file)).toBe(false);
    }
  });
});
