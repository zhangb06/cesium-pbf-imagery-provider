/**
 * @module core/PbfImageryProvider
 * Cesium ImageryProvider for Mapbox Vector Tiles (MVT)
 */

import { BaseRenderer, OlRenderer } from '../renderers/index.js';
import { TileCache, idToColor, colorToId } from '../utils/index.js';
import defaultStyleFunction from '../styles/defaultStyle.js';

/**
 * Cesium ImageryProvider that renders MVT tiles using OpenLayers
 *
 * @example
 * const provider = new PbfImageryProvider({
 *   url: 'https://tiles.example.com/{z}/{x}/{y}.pbf',
 *   style: myStyleFunction,
 *   tileWidth: 256,
 *   tileHeight: 256
 * });
 *
 * viewer.imageryLayers.addImageryProvider(provider);
 */
class PbfImageryProvider {
  /**
   * @param {Object} options
   * @param {string} options.url - URL template with {z}/{x}/{y} placeholders
   * @param {Function} [options.style] - Style function (feature, resolution, selected) => Style[]
   * @param {BaseRenderer} [options.renderer] - Custom renderer instance
   * @param {number} [options.tileWidth=256] - Tile width in pixels
   * @param {number} [options.tileHeight=256] - Tile height in pixels
   * @param {number[]} [options.extent=[0,0,4096,4096]] - Tile extent
   * @param {number} [options.pixelRatio=1.0] - Pixel ratio
   * @param {number} [options.cacheSize=64] - LRU cache size
   * @param {boolean} [options.debug=false] - Enable debug logging
   * @param {string} [options.backgroundColor='rgb(242,239,235)'] - Background color
   * @param {boolean} [options.enablePickFeatures=true] - Enable feature picking
   */
  constructor(options) {
    options = options || {};

    this._url = options.url;
    this._debug = Cesium.defaultValue(options.debug, false);
    this._backgroundColor = Cesium.defaultValue(options.backgroundColor, 'rgb(242,239,235)');
    this._enablePickFeatures = Cesium.defaultValue(options.enablePickFeatures, true);

    // Renderer: support injected instance or config object
    if (options.renderer instanceof BaseRenderer) {
      this._renderer = options.renderer;
    } else {
      this._renderer = new OlRenderer({
        tileWidth: options.tileWidth || 256,
        tileHeight: options.tileHeight || 256,
        extent: options.extent || [0, 0, 4096, 4096],
        transform: options.transform,
        pixelRatio: options.pixelRatio || 1.0
      });
    }

    this._style = options.style || defaultStyleFunction();

    // LRU tile cache
    this._cache = new TileCache(options.cacheSize || 64);

    // Feature cache for picking (separate from canvas cache)
    this._featuresCache = new Map();

    // Cesium ImageryProvider interface
    this._tilingScheme = new Cesium.WebMercatorTilingScheme();
    this._rectangle = this._tilingScheme.rectangle;
    this._errorEvent = new Cesium.Event();
  }

  // ========== Style ==========

  get style() { return this._style; }
  set style(s) { this._style = s; }

  // ========== Picking Config ==========

  get enablePickFeatures() { return this._enablePickFeatures; }
  set enablePickFeatures(v) { this._enablePickFeatures = v; }

  // ========== Cesium ImageryProvider Interface ==========

  get tilingScheme() { return this._tilingScheme; }
  get rectangle() { return this._rectangle; }
  get errorEvent() { return this._errorEvent; }
  get ready() { return true; }
  get tileWidth() { return this._renderer.tileWidth; }
  get tileHeight() { return this._renderer.tileHeight; }
  get maximumLevel() { return 18; }
  get minimumLevel() { return 0; }

  getTileDataAvailability() {
    return undefined;
  }

  // ========== Core Methods ==========

  /**
   * Request tile image
   * @param {number} x
   * @param {number} y
   * @param {number} level
   * @param {Object} request
   * @returns {Promise<HTMLCanvasElement|null>}
   */
  requestImage(x, y, level, request) {
    const templateValues = this._buildTemplateValues(x, y, level);
    const url = this._buildUrl(templateValues);
    const resource = new Cesium.Resource({ url });

    return this._parseTile(resource, level, x, y);
  }

  _buildTemplateValues(x, y, level) {
    const templateRegex = /\{([^}]+)\}/g;
    const match = this._url.match(templateRegex);
    const templateValues = {};

    if (Cesium.defined(match)) {
      match.forEach(tag => {
        const key = tag.substring(1, tag.length - 1);
        templateValues[key] = this._getTagValue(key, x, y, level);
      });
    }

    return templateValues;
  }

  _buildUrl(templateValues) {
    let url = this._url;
    Object.keys(templateValues).forEach(key => {
      url = url.replace(`{${key}}`, templateValues[key]);
    });
    return url;
  }

  _getTagValue(key, x, y, level) {
    switch (key) {
      case 'x': return x;
      case 'y': return y;
      case 'z': return level;
      case 'level': return level;
      case 's': return 'abcd'[Math.abs(x + y + level) % 4];
      default: return '';
    }
  }

  _parseTile(resource, level, x, y) {
    const self = this;
    const cacheKey = `${level}/${x}/${y}`;

    // Check cache
    const cached = this._cache.get(cacheKey);
    if (cached) {
      return Promise.resolve(cached);
    }

    const fetchPromise = resource.fetchArrayBuffer();
    if (!fetchPromise) return Promise.resolve(null);

    return fetchPromise.then(arrayBuffer => {
      if (!arrayBuffer) return null;

      const canvas = document.createElement('canvas');
      canvas.width = self._renderer.tileWidth;
      canvas.height = self._renderer.tileHeight;
      const ctx = canvas.getContext('2d');

      // Fill background
      if (self._backgroundColor !== 'transparent') {
        ctx.fillStyle = self._backgroundColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      const features = self._renderer.readFeatures(arrayBuffer, level);

      if (features.length === 0) {
        if (self._debug) console.log(`Tile ${level}/${x}/${y}: 0 features`);
        return canvas;
      }

      // Render to main canvas
      self._renderer.render(ctx, features, self._style);

      // Cache canvas
      const cachedCanvas = document.createElement('canvas');
      cachedCanvas.width = canvas.width;
      cachedCanvas.height = canvas.height;
      cachedCanvas.getContext('2d').drawImage(canvas, 0, 0);
      self._cache.set(cacheKey, cachedCanvas);

      // Create Hit Canvas for picking
      if (self._enablePickFeatures) {
        const hitCanvas = document.createElement('canvas');
        hitCanvas.width = self._renderer.tileWidth;
        hitCanvas.height = self._renderer.tileHeight;
        const hitCtx = hitCanvas.getContext('2d');

        // Render hit canvas with ID-encoded colors
        self._renderHitCanvas(hitCtx, features, level, x, y);

        // Cache features and hit ImageData
        const hitImageData = hitCtx.getImageData(0, 0, hitCanvas.width, hitCanvas.height);
        self._featuresCache.set(cacheKey, {
          features: features,
          hitImageData: hitImageData,
          level: level,
          x: x,
          y: y
        });
        self._debug && console.log(`[PbfImageryProvider] Cached tile ${cacheKey} with ${features.length} features, _featuresCache size: ${self._featuresCache.size}`);
      }

      if (self._debug) {
        console.log(`Tile ${level}/${x}/${y}: ${features.length} features`);
      }

      return canvas;
    }).catch(err => {
      console.error('PbfImageryProvider error:', err);
      return null;
    });
  }

  /**
   * Render Hit Canvas with ID-encoded colors for feature picking
   */
  _renderHitCanvas(hitCtx, features, level, tileX, tileY) {
    const transform = this._renderer.getTransform ? this._renderer.getTransform() : this._renderer.transform;

    // Separate label/poi features from geometry features
    const labelFeatures = [];
    const geometryFeatures = [];

    for (let i = 0; i < features.length; i++) {
      const feature = features[i];
      const layer = feature.get('layer') || '';
      const entry = { feature, originalIndex: i };
      if (layer.includes('label') || layer.includes('poi')) {
        labelFeatures.push(entry);
      } else {
        geometryFeatures.push(entry);
      }
    }

    // Save state and set clipping area
    hitCtx.save();

    // Create tile boundary clip path
    hitCtx.beginPath();
    hitCtx.rect(0, 0, this._renderer.tileWidth, this._renderer.tileHeight);
    hitCtx.clip();

    // Render geometry features first
    for (const { feature, originalIndex } of geometryFeatures) {
      this._renderFeatureToHitCanvas(hitCtx, feature, originalIndex, transform, false);
    }

    // Render label features on top
    for (const { feature, originalIndex } of labelFeatures) {
      this._renderFeatureToHitCanvas(hitCtx, feature, originalIndex, transform, true);
    }

    // Restore state
    hitCtx.restore();
  }

  /**
   * Render single feature to Hit Canvas
   */
  _renderFeatureToHitCanvas(hitCtx, feature, featureIdx, transform, isLabel) {
    const [r, g, b] = idToColor(featureIdx);
    hitCtx.fillStyle = `rgba(${r},${g},${b},1)`;
    hitCtx.strokeStyle = `rgba(${r},${g},${b},1)`;

    const geometry = feature.getGeometry();
    const geomType = geometry.getType();
    const flatCoords = geometry.getFlatCoordinates();
    const stride = geometry.getStride ? geometry.getStride() : 2;
    const ends = geometry.getEnds ? geometry.getEnds() : null;

    if (geomType === 'LineString' || geomType === 'MultiLineString') {
      let offset = 0;
      const lineEnds = ends || [flatCoords.length];
      for (let j = 0; j < lineEnds.length; j++) {
        const end = lineEnds[j];
        hitCtx.beginPath();
        for (let k = offset; k < end; k += stride) {
          const px = flatCoords[k] * transform[0] + transform[4];
          const py = flatCoords[k + 1] * transform[3] + transform[5];
          if (k === offset) {
            hitCtx.moveTo(px, py);
          } else {
            hitCtx.lineTo(px, py);
          }
        }
        hitCtx.lineWidth = isLabel ? 3 : 7;
        hitCtx.lineCap = 'round';
        hitCtx.lineJoin = 'round';
        hitCtx.stroke();
        offset = end;
      }
    } else if (geomType === 'Polygon' || geomType === 'MultiPolygon' || geomType === 'LinearRing') {
      let offset = 0;
      const polyEnds = ends || [flatCoords.length];
      for (let j = 0; j < polyEnds.length; j++) {
        const end = polyEnds[j];
        hitCtx.beginPath();
        for (let k = offset; k < end; k += stride) {
          const px = flatCoords[k] * transform[0] + transform[4];
          const py = flatCoords[k + 1] * transform[3] + transform[5];
          if (k === offset) {
            hitCtx.moveTo(px, py);
          } else {
            hitCtx.lineTo(px, py);
          }
        }
        hitCtx.closePath();
        hitCtx.fill('evenodd');
        offset = end;
      }
    } else if (geomType === 'Point' || geomType === 'MultiPoint') {
      for (let j = 0; j < flatCoords.length; j += stride) {
        const px = flatCoords[j] * transform[0] + transform[4];
        const py = flatCoords[j + 1] * transform[3] + transform[5];
        const radius = isLabel ? 15 : 10;
        hitCtx.beginPath();
        hitCtx.arc(px, py, radius, 0, Math.PI * 2);
        hitCtx.fill();
      }
    }
  }

  // ========== Highlighting ==========

  /**
   * Render single feature to image (for selection highlighting)
   * @param {Object} feature - OpenLayers feature
   * @param {Function} highlightStyleFunction - Highlight style function
   * @returns {string} Canvas data URL
   */
  renderFeatureToImage(feature, highlightStyleFunction) {
    const canvas = document.createElement('canvas');
    canvas.width = this._renderer.tileWidth;
    canvas.height = this._renderer.tileHeight;
    const ctx = canvas.getContext('2d');

    // Transparent background
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Render single feature with highlight style
    this._renderer.renderFeature(ctx, feature, highlightStyleFunction);

    return canvas.toDataURL();
  }

  // ========== Picking ==========

  /**
   * Pick features at longitude/latitude position
   * Compatible with Cesium ImageryProvider.pickFeatures signature
   * Returns Cesium InfoBox compatible format
   * @param {number} x - Tile X (Cesium provides this)
   * @param {number} y - Tile Y (Cesium provides this)
   * @param {number} level - Tile level (Cesium provides this)
   * @param {number} longitude - Longitude in radians
   * @param {number} latitude - Latitude in radians
   * @returns {Promise<Array|null>} Array of feature info for Cesium InfoBox, or null
   */
  pickFeatures(x, y, level, longitude, latitude) {
    this._debug && console.log(`[PbfImageryProvider] pickFeatures: x=${x}, y=${y}, level=${level}, lon=${longitude?.toFixed(4)}, lat=${latitude?.toFixed(4)}`);

    // Cesium provides tile coords directly, use them
    const cacheKey = `${level}/${x}/${y}`;
    const tileData = this._featuresCache.get(cacheKey);

    if (!tileData) {
      this._debug && console.log(`[PbfImageryProvider] Cache miss for ${cacheKey}`);
      return Promise.resolve(null);
    }

    const result = this._pickFromTileData(tileData, longitude, latitude, level, x, y);

    if (!result) {
      return Promise.resolve(null);
    }

    // Convert to Cesium InfoBox format
    const properties = result.properties;
    const name = properties.name || properties.name_en || properties.name_zh || result.layer || 'Feature';

    // Build HTML description table
    const htmlParts = ['<table class="cesium-infoBox-defaultTable">'];
    for (const [key, value] of Object.entries(properties)) {
      if (value !== undefined && value !== null) {
        htmlParts.push(`<tr><td>${key}</td><td>${value}</td></tr>`);
      }
    }
    htmlParts.push('</table>');

    return Promise.resolve([{
      name: String(name),
      description: htmlParts.join(''),
      position: Cesium.Cartesian3.fromRadians(longitude, latitude)
    }]);
  }

  /**
   * Legacy alias for pickFeatures - returns raw feature data
   * @deprecated Use pickFeatures for Cesium InfoBox compatibility
   * @param {number} longitude - Longitude in radians
   * @param {number} latitude - Latitude in radians
   * @returns {Object|null} Raw feature info
   */
  pickFeature(longitude, latitude) {
    this._debug && console.log(`[PbfImageryProvider] pickFeature (legacy): lon=${longitude}, lat=${latitude}`);

    const cartographic = new Cesium.Cartographic(longitude, latitude);
    const tilingScheme = this._tilingScheme;
    const tileCoords = tilingScheme.positionToTileXY(cartographic, Math.floor(this.maximumLevel));

    if (!tileCoords) {
      return null;
    }

    // Try to find cache at any level
    for (let lvl = this.maximumLevel; lvl >= this.minimumLevel; lvl--) {
      const scale = Math.pow(2, this.maximumLevel - lvl);
      const tx = Math.floor(tileCoords.x / scale);
      const ty = Math.floor(tileCoords.y / scale);
      const cacheKey = `${lvl}/${tx}/${ty}`;
      const tileData = this._featuresCache.get(cacheKey);
      if (tileData) {
        return this._pickFromTileData(tileData, longitude, latitude, lvl, tx, ty);
      }
    }
    return null;
  }

  /**
   * Legacy alias for pickFeatures
   * @deprecated Use pickFeatures instead
   */
  pickFeature(longitude, latitude) {
    return this.pickFeatures(0, 0, 0, longitude, latitude);
  }

  _pickFromTileData(tileData, longitude, latitude, level, tileX, tileY) {
    const tilingScheme = this._tilingScheme;
    const tileRect = tilingScheme.tileXYToRectangle(tileX, tileY, level);

    // Calculate relative position within tile
    const relativeX = (longitude - tileRect.west) / (tileRect.east - tileRect.west);
    const relativeY = (tileRect.north - latitude) / (tileRect.north - tileRect.south);

    // Calculate pixel coordinates in hitImageData
    const pixelX = Math.floor(relativeX * tileData.hitImageData.width);
    const pixelY = Math.floor(relativeY * tileData.hitImageData.height);

    this._debug && console.log(`[PbfImageryProvider] tileRect: west=${tileRect.west.toFixed(4)}, east=${tileRect.east.toFixed(4)}, north=${tileRect.north.toFixed(4)}, south=${tileRect.south.toFixed(4)}`);
    this._debug && console.log(`[PbfImageryProvider] relativeX=${relativeX.toFixed(4)}, relativeY=${relativeY.toFixed(4)}, pixelX=${pixelX}, pixelY=${pixelY}, imgSize=${tileData.hitImageData.width}x${tileData.hitImageData.height}`);

    // Read pixel color and decode to feature ID
    const idx = (pixelY * tileData.hitImageData.width + pixelX) * 4;
    const r = tileData.hitImageData.data[idx];
    const g = tileData.hitImageData.data[idx + 1];
    const b = tileData.hitImageData.data[idx + 2];

    this._debug && console.log(`[PbfImageryProvider] pixel color: r=${r}, g=${g}, b=${b}`);

    if (r === 0 && g === 0 && b === 0) {
      this._debug && console.log(`[PbfImageryProvider] Black pixel, no feature`);
      return null;
    }

    const featureId = colorToId(r, g, b, 255);
    this._debug && console.log(`[PbfImageryProvider] featureId=${featureId}, features.length=${tileData.features.length}`);

    if (featureId < 0 || featureId >= tileData.features.length) {
      this._debug && console.log(`[PbfImageryProvider] featureId out of range`);
      return null;
    }

    const feature = tileData.features[featureId];

    return {
      feature: feature,
      id: featureId,
      layer: feature.get('layer') || '',
      properties: feature.getProperties(),
      geometry: feature.getGeometry(),
      level: level,
      tileX: tileX,
      tileY: tileY
    };
  }
}

export default PbfImageryProvider;
