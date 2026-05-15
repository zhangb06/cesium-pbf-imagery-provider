/**
 * @module utils/cache
 * LRU Cache for tile caching
 */

/**
 * Simple LRU Cache implementation
 */
export class TileCache {
  /**
   * @param {number} [maxSize=64] - Maximum number of entries
   */
  constructor(maxSize = 64) {
    this._maxSize = maxSize;
    this._cache = new Map();
  }

  /**
   * Get value by key, moves entry to end (most recently used)
   * @param {string} key
   * @returns {*} cached value or undefined
   */
  get(key) {
    const item = this._cache.get(key);
    if (item) {
      this._cache.delete(key);
      this._cache.set(key, item);
    }
    return item;
  }

  /**
   * Set value, removes oldest entry if at capacity
   * @param {string} key
   * @param {*} value
   */
  set(key, value) {
    if (this._cache.has(key)) {
      this._cache.delete(key);
    } else if (this._cache.size >= this._maxSize) {
      const firstKey = this._cache.keys().next().value;
      this._cache.delete(firstKey);
    }
    this._cache.set(key, value);
  }

  /**
   * Clear all entries
   */
  clear() {
    this._cache.clear();
  }

  /**
   * Get current size
   * @returns {number}
   */
  get size() {
    return this._cache.size;
  }
}
