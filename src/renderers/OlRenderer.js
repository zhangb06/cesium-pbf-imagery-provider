/**
 * @module renderers/OlRenderer
 * OpenLayers 10.x MVT renderer
 */

import BaseRenderer from './BaseRenderer.js';
import MVT from 'ol/format/MVT';
import BuilderGroup from 'ol/render/canvas/BuilderGroup.js';
import ExecutorGroup from 'ol/render/canvas/ExecutorGroup.js';
import { renderFeature } from 'ol/renderer/vector.js';
import Text from 'ol/style/Text.js';

/**
 * OpenLayers 10.x renderer for MVT tiles
 */
class OlRenderer extends BaseRenderer {
  /**
   * @param {Object} options
   * @param {number} [options.tileWidth=256]
   * @param {number} [options.tileHeight=256]
   * @param {number[]} [options.extent=[0,0,4096,4096]]
   * @param {number} [options.pixelRatio=1.0]
   */
  constructor(options = {}) {
    super(options);

    // OL 10 MVT parser
    this._format = new MVT({
      featureClass: options.featureClass,
      extent: this._extent
    });

    // BuilderGroup for building render instructions
    this._builderGroup = new BuilderGroup(
      0,
      this._extent,
      1,
      this._pixelRatio
    );

    // Cached ExecutorGroup
    this._executorGroup = null;
    this._lastInstructions = null;
  }

  /**
   * Read features from MVT array buffer
   * @param {ArrayBuffer} arrayBuffer
   * @param {number} level
   * @returns {Array} Features
   */
  readFeatures(arrayBuffer, level) {
    return this._format.readFeatures(arrayBuffer, {
      extent: this._extent,
      level: level
    });
  }

  /**
   * Get render transform matrix
   * Maps tile coordinates (0-extent) to canvas coordinates (0-width/height)
   */
  getTransform() {
    return [
      this._pixelRatio * this._tileWidth / this._extent[2],
      0,
      0,
      -this._pixelRatio * this._tileHeight / this._extent[3],
      0,
      this._pixelRatio * this._tileHeight
    ];
  }

  /**
   * Render features to canvas
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array} features
   * @param {Function} styleFunction
   */
  render(ctx, features, styleFunction) {
    if (features.length === 0) return;

    // Rebuild BuilderGroup
    this._builderGroup = new BuilderGroup(
      0,
      this._extent,
      1,
      this._pixelRatio
    );

    const transform = this.getTransform();
    const squaredTolerance = 16;
    const canvasSize = [this._tileWidth, this._tileHeight];

    // Render each feature
    for (let i = 0; i < features.length; i++) {
      const feature = features[i];
      let styles;

      if (typeof styleFunction === 'function') {
        const styleResult = styleFunction(feature, 1, false);
        styles = Array.isArray(styleResult) ? styleResult : (styleResult ? [styleResult] : []);
      } else {
        styles = [];
      }

      if (styles.length === 0) continue;

      for (let j = 0; j < styles.length; j++) {
        try {
          let style = styles[j];
          style = this._adjustTextStyleForBoundary(ctx, style, feature, transform, canvasSize);

          renderFeature(
            this._builderGroup,
            feature,
            style,
            squaredTolerance,
            () => {},
            undefined,
            undefined,
            i
          );
        } catch (e) {
          console.warn('renderFeature error:', e);
        }
      }
    }

    // Finish building and get instructions
    const instructions = this._builderGroup.finish();

    // Check if we need to rebuild ExecutorGroup
    if (!this._executorGroup || this._lastInstructions !== instructions) {
      this._lastInstructions = instructions;
      this._executorGroup = new ExecutorGroup(
        this._extent,
        1,
        this._pixelRatio,
        true,
        instructions,
        undefined,
        false
      );
    }

    // Execute rendering

    // Save state and set clipping (ensure content is clipped at tile boundaries)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvasSize[0], canvasSize[1]);
    ctx.clip();

    // Geometry and image layers need clipping
    this._executorGroup.execute(
      ctx,
      canvasSize,
      transform,
      0,
      true,
      ['Polygon', 'Circle', 'LineString', 'Image', 'Default'],
      null
    );

    ctx.restore();

    // Label layer without clipping (allow labels to extend beyond tile boundaries)
    this._executorGroup.execute(
      ctx,
      canvasSize,
      transform,
      0,
      true,
      ['Text'],
      null
    );
  }

  /**
   * Render single feature to canvas (for highlighting)
   * @param {CanvasRenderingContext2D} ctx
   * @param {Object} feature
   * @param {Function} styleFunction
   */
  renderFeature(ctx, feature, styleFunction) {
    let styles;

    if (typeof styleFunction === 'function') {
      const styleResult = styleFunction(feature, 1, false);
      styles = Array.isArray(styleResult) ? styleResult : (styleResult ? [styleResult] : []);
    } else if (Array.isArray(styleFunction)) {
      styles = styleFunction;
    } else {
      styles = styleFunction ? [styleFunction] : [];
    }

    if (styles.length === 0) return;

    const geom = feature.getGeometry();
    if (!geom) return;

    const transform = this.getTransform();
    const canvasSize = [this._tileWidth, this._tileHeight];

    // Create BuilderGroup for single feature
    const builderGroup = new BuilderGroup(
      0,
      this._extent,
      1,
      this._pixelRatio
    );

    const squaredTolerance = 16;

    for (let j = 0; j < styles.length; j++) {
      try {
        let style = styles[j];
        style = this._adjustTextStyleForBoundary(ctx, style, feature, transform, canvasSize);

        renderFeature(
          builderGroup,
          feature,
          style,
          squaredTolerance,
          () => {},
          undefined,
          undefined,
          0
        );
      } catch (e) {
        console.warn('renderFeature error:', e);
      }
    }

    // Finish building
    const instructions = builderGroup.finish();

    // Create temporary ExecutorGroup
    const executorGroup = new ExecutorGroup(
      this._extent,
      1,
      this._pixelRatio,
      true,
      instructions,
      undefined,
      false
    );

    // Save state
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, canvasSize[0], canvasSize[1]);
    ctx.clip();

    // Execute rendering
    executorGroup.execute(
      ctx,
      canvasSize,
      transform,
      0,
      true,
      ['Polygon', 'Circle', 'LineString', 'Image', 'Default'],
      null
    );

    ctx.restore();

    // Label layer
    ctx.save();
    executorGroup.execute(
      ctx,
      canvasSize,
      transform,
      0,
      true,
      ['Text'],
      null
    );
    ctx.restore();
  }

  /**
   * Adjust text style if it extends beyond tile boundaries
   * @returns {Object} New style (cloned and modified)
   */
  _adjustTextStyleForBoundary(ctx, style, feature, transform, canvasSize) {
    if (typeof style.getText !== 'function' || !style.getText()) {
      return style;
    }

    const textStyle = style.getText();
    const text = textStyle.getText();
    if (!text) return style;

    const geom = feature.getGeometry();
    if (!geom) return style;

    const flatCoords = geom.getFlatCoordinates();
    if (!flatCoords) return style;

    // Calculate label center on canvas
    const labelX = flatCoords[0] * transform[0] + transform[4];

    // Measure text width
    const font = textStyle.getFont() || '16px sans-serif';
    const scale = textStyle.getScale() || 1;

    ctx.save();
    ctx.font = font;
    const metrics = ctx.measureText(text);
    const textWidth = metrics.width * scale;
    ctx.restore();

    // Get anchor
    let anchorX = 0.5;
    if (textStyle && typeof textStyle.getAnchor === 'function') {
      const anchor = textStyle.getAnchor();
      anchorX = Array.isArray(anchor) ? anchor[0] : 0.5;
    }

    // Calculate text boundaries
    const textLeft = labelX - textWidth * anchorX;
    const textRight = labelX + textWidth * (1 - anchorX);

    // Check if out of bounds
    if (textLeft >= 0 && textRight <= canvasSize[0]) {
      return style;
    }

    // Out of bounds, create new TextStyle clone with adjusted alignment
    const TextClass = this._getTextStyleClass();
    let newOffsetX = 0;
    let newAnchorX = anchorX;

    if (textLeft < 0) {
      newAnchorX = 0;
      newOffsetX = textWidth * 0.5;
    } else if (textRight > canvasSize[0]) {
      newAnchorX = 1;
      newOffsetX = -textWidth * 0.5;
    }

    const getProp = (obj, name, defaultVal) => {
      if (obj && typeof obj[name] === 'function') {
        return obj[name]();
      }
      return obj ? obj[name] : defaultVal;
    };

    // Create new text style
    const newTextStyle = new TextClass({
      font: getProp(textStyle, 'getFont', '16px sans-serif'),
      text: text,
      textAlign: getProp(textStyle, 'getTextAlign', 'center'),
      textBaseline: getProp(textStyle, 'getTextBaseline', 'middle'),
      fill: textStyle.getFill ? textStyle.getFill() : textStyle.fill,
      stroke: textStyle.getStroke ? textStyle.getStroke() : textStyle.stroke,
      scale: scale,
      offsetX: newOffsetX,
      offsetY: getProp(textStyle, 'getOffsetY', 0),
      rotation: getProp(textStyle, 'getRotation', 0),
      anchor: [newAnchorX, anchorX],
    });

    // Create new style clone
    const newStyle = style.clone();
    if (typeof newStyle.setText === 'function') {
      newStyle.setText(newTextStyle);
    } else {
      newStyle.text_ = newTextStyle;
    }
    return newStyle;
  }

  _getTextStyleClass() {
    return Text;
  }
}

export default OlRenderer;
