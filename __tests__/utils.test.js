// __tests__/utils.test.js
const {
  parseNumberInput,
  isValidLufs,
  isValidPeak,
  calculateAverage,
} = require("../js/utils.js");

describe("parseNumberInput", () => {
  test("should parse valid integer strings", () => {
    expect(parseNumberInput("10")).toBe(10);
    expect(parseNumberInput("-23")).toBe(-23);
    expect(parseNumberInput("0")).toBe(0);
    expect(parseNumberInput("-1")).toBe(-1);
  });

  test("should return NaN for invalid inputs", () => {
    expect(isNaN(parseNumberInput("abc"))).toBe(true);
    expect(isNaN(parseNumberInput("10.5"))).toBe(true);
    expect(isNaN(parseNumberInput(""))).toBe(true);
    expect(isNaN(parseNumberInput("   "))).toBe(true);
  });

  test("should handle null and undefined", () => {
    expect(isNaN(parseNumberInput(null))).toBe(true);
    expect(isNaN(parseNumberInput(undefined))).toBe(true);
  });

  test("should trim whitespace", () => {
    expect(parseNumberInput("  -23  ")).toBe(-23);
    expect(parseNumberInput(" 10 ")).toBe(10);
  });
});

describe("isValidLufs", () => {
  test("should accept valid LUFS values", () => {
    expect(isValidLufs(-23)).toBe(true);
    expect(isValidLufs(-70)).toBe(true);
    expect(isValidLufs(0)).toBe(true);
    expect(isValidLufs(-16)).toBe(true);
    expect(isValidLufs(-100)).toBe(true);
    expect(isValidLufs(100)).toBe(true);
    expect(isValidLufs(50)).toBe(true);
  });

  test("should reject invalid LUFS values", () => {
    expect(isValidLufs(-101)).toBe(false);
    expect(isValidLufs(101)).toBe(false);
    expect(isValidLufs(NaN)).toBe(false);
  });
});

describe("isValidPeak", () => {
  test("should accept valid Peak values", () => {
    expect(isValidPeak(-1)).toBe(true);
    expect(isValidPeak(-100)).toBe(true);
    expect(isValidPeak(0)).toBe(true);
    expect(isValidPeak(-50)).toBe(true);
    expect(isValidPeak(100)).toBe(true);
    expect(isValidPeak(50)).toBe(true);
  });

  test("should reject invalid Peak values", () => {
    expect(isValidPeak(-101)).toBe(false);
    expect(isValidPeak(101)).toBe(false);
    expect(isValidPeak(NaN)).toBe(false);
  });
});

describe("calculateAverage", () => {
  test("should calculate average of valid numbers", () => {
    expect(calculateAverage([-23, -25, -21])).toBe(-23);
    expect(calculateAverage([0, -2, -4])).toBe(-2);
    expect(calculateAverage([-1])).toBe(-1);
  });

  test("should handle arrays with mixed valid/invalid values", () => {
    expect(calculateAverage([-23, NaN, -25])).toBe(-24);
    expect(calculateAverage([0, Infinity, -2])).toBe(-1);
  });

  test("should return null for arrays with no valid values", () => {
    expect(calculateAverage([])).toBe(null);
    expect(calculateAverage([NaN, Infinity, -Infinity])).toBe(null);
  });

  test("should round the result", () => {
    // JavaScript Math.round behavior
    expect(calculateAverage([-23, -24])).toBe(-23); // (-23 + -24) / 2 = -23.5 -> -23
    expect(calculateAverage([-25, -26])).toBe(-25); // (-25 + -26) / 2 = -25.5 -> -25
    expect(calculateAverage([-1, 0, 1])).toBe(0); // (-1 + 0 + 1) / 3 = 0
    expect(calculateAverage([-20, -21, -22])).toBe(-21); // (-20 + -21 + -22) / 3 = -21
  });
});
