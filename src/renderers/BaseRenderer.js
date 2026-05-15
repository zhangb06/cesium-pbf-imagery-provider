/**
 * @module renderers/BaseRenderer
 * Base renderer class for vector tile rendering
 */

/**
 * Abstract base class for renderers.
 * Custom renderers should extend this class and implement:
 *   - readFeatures(arrayBuffer, level)
 *   - render(ctx, features, styleFunction)
 *
 * @example
 * class MyRenderer extends BaseRenderer {
 *   readFeatures(arrayBuffer, level) {
 *     return myFormat.read(arrayBuffer);
 *   }
 *   render(ctx, features, styleFunction) {
 *     // Custom rendering logic
 *   }
 * }
 */
class BaseRenderer {
  /**
   * @param {Object} options
   * @param {number} [options.tileWidth=256] - Tile width in pixels
   * @param {number} [options.tileHeight=256] - Tile height in pixels
   * @param {number[]} [options.extent=[0,0,4096,4096]] - Tile extent in tile coordinates
   * @param {number[]} [options.transform] - Coordinate transform matrix
   * @param {number} [options.pixelRatio=1.0] - Pixel ratio
   */
  constructor(options = {}) {
    this._tileWidth = options.tileWidth || 256;
    this._tileHeight = options.tileHeight || 256;
    this._extent = options.extent || [0, 0, 4096, 4096];
    this._transform = options.transform || [0.125, 0, 0, 0.125, 0, 0];
    this._pixelRatio = options.pixelRatio || 1.0;
  }

  get tileWidth() { return this._tileWidth; }
  get tileHeight() { return this._tileHeight; }
  get extent() { return this._extent; }
  get transform() { return this._transform; }
  get pixelRatio() { return this._pixelRatio; }

  /**
   * Parse vector data into feature array
   * @param {ArrayBuffer} arrayBuffer
   * @param {number} level
   * @returns {Array} Feature array
   */
  readFeatures(arrayBuffer, level) {
    throw new Error('Subclass must implement readFeatures');
  }

  /**
   * Render features to canvas
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array} features
   * @param {Function} styleFunction - (feature, resolution, selected) => styles[]
   */
  render(ctx, features, styleFunction) {
    throw new Error('Subclass must implement render');
  }
}

export default BaseRenderer;
