/**
 * @module styles/defaultStyle
 * Default style function for vector tiles
 */

import Style from 'ol/style/Style';
import Stroke from 'ol/style/Stroke';
import Fill from 'ol/style/Fill';
import Circle from 'ol/style/Circle';

/**
 * Create a default style function for mapbox streets style
 * @returns {Function} Style function (feature, resolution, selected) => Style[]
 */
export default function defaultStyleFunction() {
  return function(feature, resolution, selected) {
    const geomType = feature.getGeometry().getType();
    const layer = feature.get('layer') || '';
    const cls = feature.get('fclass') || '';
    const styles = [];

    let strokeColor = '#3c3c3c';
    let strokeWidth = 1.5;
    let fillColor = 'rgba(200,200,200,0.3)';

    // Road styling
    if (layer === 'road' || layer === 'bridge' || layer === 'tunnel') {
      if (cls === 'motorway' || cls === 'motorway_link') {
        strokeColor = '#e9ac77';
        strokeWidth = 2.5;
      } else if (cls === 'main') {
        strokeColor = '#cf9b6f';
        strokeWidth = 2;
      } else {
        strokeColor = '#cfcdca';
        strokeWidth = 1;
      }
    }

    // Water styling
    if (layer === 'waterway' || layer === 'water') {
      strokeColor = '#a0c8f0';
      fillColor = 'rgba(160,200,240,0.5)';
    }

    // Building styling
    if (layer === 'building') {
      strokeColor = '#dfdbd7';
      strokeWidth = 0.5;
      fillColor = 'rgba(242,234,226,0.8)';
    }

    // Landuse styling
    if (layer === 'landuse' || layer === 'landuse_overlay') {
      fillColor = 'rgba(200,220,180,0.5)';
      strokeColor = 'transparent';
    }

    const stroke = new Stroke({ color: strokeColor, width: strokeWidth });
    const fill = new Fill({ color: fillColor });

    if (geomType === 'LineString' || geomType === 'MultiLineString') {
      styles.push(new Style({ stroke }));
    } else if (geomType === 'Polygon' || geomType === 'MultiPolygon') {
      styles.push(new Style({ stroke, fill }));
    } else if (geomType === 'Point' || geomType === 'MultiPoint') {
      styles.push(new Style({ image: new Circle({ radius: 5, fill, stroke }) }));
    } else {
      styles.push(new Style({ stroke, fill }));
    }

    return styles;
  };
}
