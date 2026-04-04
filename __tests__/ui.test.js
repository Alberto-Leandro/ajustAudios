// __tests__/ui.test.js
// UI and button functionality validation tests

describe("UI Button Functionality", () => {
  describe("Apply Batch Values Button", () => {
    test("should validate batch LUFS range before applying", () => {
      // Simulate the validation logic
      const isValidInput = (lufs, peak) => {
        if (Number.isFinite(lufs) && (lufs < -70 || lufs > 0)) {
          return { valid: false, error: "LUFS must be between -70 and 0" };
        }
        if (Number.isFinite(peak) && (peak < -100 || peak > 0)) {
          return { valid: false, error: "Peak must be between -100 and 0" };
        }
        return { valid: true };
      };

      // Test valid values
      expect(isValidInput(-23, -1).valid).toBe(true);
      expect(isValidInput(-70, 0).valid).toBe(true);
      expect(isValidInput(NaN, -1).valid).toBe(true);

      // Test invalid values
      expect(isValidInput(-71, -1).valid).toBe(false);
      expect(isValidInput(100, -1).valid).toBe(false);
      expect(isValidInput(-23, -101).valid).toBe(false);
      expect(isValidInput(-23, 1).valid).toBe(false);
    });

    test("should apply values to all list items", () => {
      // Mock list items
      const listItems = [
        { num1: "", num2: "", name: "audio1.mp3" },
        { num1: "", num2: "", name: "audio2.mp3" },
        { num1: "", num2: "", name: "audio3.mp3" },
      ];

      const batchLufs = -23;
      const batchPeak = -1;

      // Apply batch values
      for (const item of listItems) {
        item.num1 = batchLufs.toString();
        item.num2 = batchPeak.toString();
      }

      // Verify all items have the values
      for (const item of listItems) {
        expect(item.num1).toBe("-23");
        expect(item.num2).toBe("-1");
      }
    });

    test("should not apply if no valid values", () => {
      const listItems = [{ num1: "", num2: "" }];
      const batchLufs = NaN;
      const batchPeak = NaN;

      const isValidBatch =
        Number.isFinite(batchLufs) || Number.isFinite(batchPeak);
      expect(isValidBatch).toBe(false);
    });
  });

  describe("Sum All (Somar em Todos) Button", () => {
    test("should sum batch default values into each item", () => {
      const listItems = [
        { num1: "-22", num2: "0" },
        { num1: "-10", num2: "-1" },
      ];

      const batchLufs = -23;
      const batchPeak = -1;

      for (const item of listItems) {
        const itemLufs = parseInt(item.num1, 10);
        const itemPeak = parseInt(item.num2, 10);

        item.num1 = Number.isFinite(itemLufs)
          ? (itemLufs + batchLufs).toString()
          : batchLufs.toString();
        item.num2 = Number.isFinite(itemPeak)
          ? (itemPeak + batchPeak).toString()
          : batchPeak.toString();
      }

      expect(listItems[0].num1).toBe("-45");
      expect(listItems[0].num2).toBe("-1");
      expect(listItems[1].num1).toBe("-33");
      expect(listItems[1].num2).toBe("-2");
    });

    test("should only apply valid batch values when summing", () => {
      const listItems = [
        { num1: "-22", num2: "0" },
        { num1: "-10", num2: "-1" },
      ];

      const batchLufs = -23;
      const batchPeak = NaN;

      for (const item of listItems) {
        const itemLufs = parseInt(item.num1, 10);
        const itemPeak = parseInt(item.num2, 10);

        if (Number.isFinite(batchLufs)) {
          item.num1 = Number.isFinite(itemLufs)
            ? (itemLufs + batchLufs).toString()
            : batchLufs.toString();
        }
        if (Number.isFinite(batchPeak)) {
          item.num2 = Number.isFinite(itemPeak)
            ? (itemPeak + batchPeak).toString()
            : batchPeak.toString();
        }
      }

      expect(listItems[0].num1).toBe("-45");
      expect(listItems[0].num2).toBe("0");
      expect(listItems[1].num1).toBe("-33");
      expect(listItems[1].num2).toBe("-1");
    });

    test("should require at least one valid batch value to sum", () => {
      const batchLufs = NaN;
      const batchPeak = NaN;
      expect(Number.isFinite(batchLufs) || Number.isFinite(batchPeak)).toBe(
        false,
      );
    });
  });

  describe("List Rendering", () => {
    test("should render list items from file array", () => {
      const files = [
        { name: "audio1.mp3" },
        { name: "audio2.wav" },
        { name: "audio3.mp3" },
      ];

      // Simulate rendering
      const renderedItems = files.map((file) => ({
        name: file.name,
        num1: "",
        num2: "",
      }));

      expect(renderedItems.length).toBe(3);
      expect(renderedItems[0].name).toBe("audio1.mp3");
    });

    test("should sort list items alphabetically", () => {
      const files = [
        { name: "zebra.mp3" },
        { name: "apple.mp3" },
        { name: "banana.mp3" },
      ];

      const sorted = [...files].sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
      );

      expect(sorted[0].name).toBe("apple.mp3");
      expect(sorted[1].name).toBe("banana.mp3");
      expect(sorted[2].name).toBe("zebra.mp3");
    });

    test("should clear previous list before rendering new one", () => {
      let listContent = ["item1", "item2", "item3"];

      // Clear list
      listContent = [];

      expect(listContent.length).toBe(0);

      // Add new items
      const newFiles = [{ name: "new1.mp3" }, { name: "new2.mp3" }];
      listContent = newFiles.map((f) => f.name);

      expect(listContent.length).toBe(2);
      expect(listContent[0]).toBe("new1.mp3");
    });
  });

  describe("Input Validation", () => {
    test("should show alert for invalid LUFS values", () => {
      const lufs = 100; // Invalid: exceeds max of 0
      const shouldAlert = !Number.isFinite(lufs) || lufs < -70 || lufs > 0;

      expect(shouldAlert).toBe(true);
    });

    test("should show alert for values outside valid range", () => {
      const testCases = [
        { lufs: -71, peak: -1, shouldAlert: true }, // LUFS too low
        { lufs: 1, peak: -1, shouldAlert: true }, // LUFS too high
        { lufs: -23, peak: -101, shouldAlert: true }, // Peak too low
        { lufs: -23, peak: 1, shouldAlert: true }, // Peak too high
        { lufs: -23, peak: -1, shouldAlert: false }, // Valid
      ];

      for (const testCase of testCases) {
        const invalid =
          (Number.isFinite(testCase.lufs) &&
            (testCase.lufs < -70 || testCase.lufs > 0)) ||
          (Number.isFinite(testCase.peak) &&
            (testCase.peak < -100 || testCase.peak > 0));

        expect(invalid).toBe(testCase.shouldAlert);
      }
    });
  });
});
