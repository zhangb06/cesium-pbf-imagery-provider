/**
 * @module utils/color
 * ID <-> RGBA color encoding utilities
 */

/**
 * Convert feature ID to RGBA color
 * ID must be < 16,777,216 (24bit)
 * @param {number} id - Feature ID
 * @returns {[number, number, number, number]} RGBA components [r, g, b, a]
 */
export function idToColor(id) {
  return [
    id & 0xFF,           // R
    (id >> 8) & 0xFF,    // G
    (id >> 16) & 0xFF,   // B
    255                 // A (fully opaque)
  ];
}

/**
 * Convert RGBA color to feature ID
 * @param {number} r - Red component
 * @param {number} g - Green component
 * @param {number} b - Blue component
 * @param {number} a - Alpha component
 * @returns {number} Feature ID
 */
export function colorToId(r, g, b, a) {
  return r | (g << 8) | (b << 16);
}
