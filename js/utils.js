// js/utils.js - Utility functions that can be tested

/**
 * Parse a number input string, accepting only integers
 * @param {string} str - The input string
 * @returns {number} - The parsed integer or NaN
 */
function parseNumberInput(str) {
  if (str === undefined || str === null) return NaN;
  const s = String(str).trim();
  if (s.length === 0) return NaN;
  if (!/^-?\d+$/.test(s)) return NaN;
  return parseInt(s, 10);
}

/**
 * Validate LUFS value
 * @param {number} val - The LUFS value to validate
 * @returns {boolean} - True if valid
 */
function isValidLufs(val) {
  return Number.isFinite(val) && val >= -100 && val <= 100;
}

/**
 * Validate Peak value in dBFS
 * @param {number} val - The Peak value to validate
 * @returns {boolean} - True if valid
 */
function isValidPeak(val) {
  return Number.isFinite(val) && val >= -100 && val <= 100;
}

/**
 * Calculate average of valid numbers
 * @param {number[]} values - Array of values to average
 * @returns {number|null} - Rounded average or null if no valid values
 */
function calculateAverage(values) {
  const validValues = values.filter((v) => Number.isFinite(v));
  if (validValues.length === 0) return null;
  const sum = validValues.reduce((a, b) => a + b, 0);
  return Math.round(sum / validValues.length);
}

// Export for Node.js (tests)
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseNumberInput,
    isValidLufs,
    isValidPeak,
    calculateAverage,
  };
}

// Make available to browser
if (typeof window !== "undefined") {
  window.appUtils = {
    parseNumberInput,
    isValidLufs,
    isValidPeak,
    calculateAverage,
  };
}
