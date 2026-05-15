/**
 * @module core/PbfSelector
 * Feature selection helper for Cesium scenes
 */

import Style from 'ol/style/Style';
import Stroke from 'ol/style/Stroke';
import Fill from 'ol/style/Fill';
import Circle from 'ol/style/Circle';

/**
 * Helper class for selecting and highlighting features in PbfImageryProvider
 *
 * @example
 * const selector = new PbfSelector(viewer, provider);
 *
 * // Click to select
 * handler.setInputAction(function(ev) {
 *   const result = provider.pickFeature(longitude, latitude);
 *   if (result) {
 *     selector.select(result);
 *   }
 * }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
 */
class PbfSelector {
  /**
   * @param {Cesium.Viewer} viewer - Cesium Viewer instance
   * @param {PbfImageryProvider} provider - PbfImageryProvider instance
   * @param {Object} [options]
   * @param {Function} [options.highlightStyleFunction] - Custom highlight style function
   */
  constructor(viewer, provider, options = {}) {
    this._viewer = viewer;
    this._provider = provider;
    this._entity = null;

    // Default highlight style: yellow stroke
    this._highlightStyleFunction = options.highlightStyleFunction || this._defaultHighlightStyle.bind(this);
  }

  /**
   * Default highlight style function
   * @param {Object} feature - OpenLayers feature
   * @returns {Style} OL Style
   */
  _defaultHighlightStyle(feature) {
    const geomType = feature.getGeometry().getType();

    if (geomType === 'LineString' || geomType === 'MultiLineString') {
      return new Style({
        stroke: new Stroke({
          color: '#FFFF00',
          width: 4
        })
      });
    } else if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
      return new Style({
        stroke: new Stroke({
          color: '#FFFF00',
          width: 3
        }),
        fill: new Fill({
          color: 'rgba(255, 255, 0, 0.3)'
        })
      });
    } else if (geomType === 'Point' || geomType === 'MultiPoint') {
      return new Style({
        image: new Circle({
          radius: 8,
          fill: new Fill({
            color: 'rgba(255, 255, 0, 0.5)'
          }),
          stroke: new Stroke({
            color: '#FFFF00',
            width: 2
          })
        })
      });
    }

    // Default
    return new Style({
      stroke: new Stroke({
        color: '#FFFF00',
        width: 3
      }),
      fill: new Fill({
        color: 'rgba(255, 255, 0, 0.2)'
      })
    });
  }

  /**
   * Select a feature
   * @param {Object} result - Result from provider.pickFeatures()
   * @param {Object} result.feature - OpenLayers feature
   * @param {number} result.level - Tile level
   * @param {number} result.tileX - Tile X
   * @param {number} result.tileY - Tile Y
   */
  select(result) {
    if (!result || !result.feature) {
      this.clear();
      return;
    }

    const { feature, level, tileX, tileY } = result;

    // Clear previous selection
    this.clear();

    // Get tile geographic bounds
    const tilingScheme = this._provider.tilingScheme;
    const tileRect = tilingScheme.tileXYToRectangle(tileX, tileY, level);

    // Render selected feature to image
    const imageUrl = this._provider.renderFeatureToImage(
      feature,
      this._highlightStyleFunction
    );

    // Create entity
    this._entity = this._viewer.entities.add({
      rectangle: {
        coordinates: tileRect,
        material: new Cesium.ImageMaterialProperty({
          image: imageUrl,
          transparent: true
        }),
        height: 0
      }
    });

    this._viewer.scene.requestRender();
  }

  /**
   * Clear selection
   */
  clear() {
    if (this._entity) {
      this._viewer.entities.remove(this._entity);
      this._entity = null;
      this._viewer.scene.requestRender();
    }
  }

  /**
   * Set custom highlight style function
   * @param {Function} styleFunction - Style function, receives feature, returns ol.style.Style
   */
  setHighlightStyleFunction(styleFunction) {
    this._highlightStyleFunction = styleFunction;
  }
}

export default PbfSelector;
