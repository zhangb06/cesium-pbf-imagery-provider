# PbfImageryProvider

CesiumJS ImageryProvider for rendering Mapbox Vector Tiles (MVT) with OpenLayers.
![Preview](image.png)

## Features

- **Vector Tile Rendering**: Render MVT tiles using OpenLayers 10.x
- **Feature Picking**: Click to identify features with encoded ID
- **Style Support**: Load styles from Mapbox style.json or use custom style functions
- **Tile Caching**: LRU cache for efficient rendering
- **No External Dependencies**: Works with any MVT tile server

## Installation

```bash
npm install pbf-imagery-provider
```

## Usage

### Basic Usage

```javascript
import { PbfImageryProvider } from 'pbf-imagery-provider';
import { defaultStyleFunction } from 'pbf-imagery-provider';

// Create the provider
const provider = new PbfImageryProvider({
  url: 'https://your-tile-server.com/{z}/{x}/{y}.pbf',
  style: defaultStyleFunction,
  tileWidth: 256,
  tileHeight: 256
});

// Add to Cesium viewer
viewer.imageryLayers.addImageryProvider(provider);
```

### With Custom Style Function

```javascript
import { PbfImageryProvider } from 'pbf-imagery-provider';
import Style from 'ol/style/Style';
import Stroke from 'ol/style/Stroke';
import Fill from 'ol/style/Fill';

const myStyleFunction = (feature) => {
  const geomType = feature.getGeometry().getType();
  
  if (geomType === 'Polygon') {
    return new Style({
      fill: new Fill({ color: 'rgba(200, 200, 200, 0.5)' }),
      stroke: new Stroke({ color: '#3c3c3c', width: 1 })
    });
  }
  
  if (geomType === 'LineString') {
    return new Style({
      stroke: new Stroke({ color: '#3c3c3c', width: 1.5 })
    });
  }
  
  return null;
};

const provider = new PbfImageryProvider({
  url: 'https://your-tile-server.com/{z}/{x}/{y}.pbf',
  style: myStyleFunction
});
```

### Using Style.json

```javascript
import { StyledImageryProvider } from 'pbf-imagery-provider';

const provider = new StyledImageryProvider({
  url: 'https://your-tile-server.com/{z}/{x}/{y}.pbf',
  styleUrl: 'https://your-style-server.com/style.json'
});

viewer.imageryLayers.addImageryProvider(provider);
```

## API

### PbfImageryProvider

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `url` | string | required | Tile URL template with {z}/{x}/{y} placeholders |
| `style` | function | defaultStyleFunction | Style function (feature) => Style[] |
| `tileWidth` | number | 256 | Tile width in pixels |
| `tileHeight` | number | 256 | Tile height in pixels |
| `extent` | Array | [0,0,4096,4096] | Tile extent in tile coordinates |
| `cacheSize` | number | 64 | Number of tiles to cache |
| `debug` | boolean | false | Enable debug logging |

### StyledImageryProvider

Extends PbfImageryProvider with style.json support.

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `url` | string | required | Tile URL template |
| `styleUrl` | string | required | URL to style.json |
| `...` | | | All PbfImageryProvider options |

### Style Function

```javascript
/**
 * @param {Object} feature - OL RenderFeature
 * @param {number} resolution - Current resolution
 * @param {boolean} selected - Whether feature is selected
 * @returns {Style[]|Style|null} - OL Style(s) or null to skip
 */
function myStyle(feature, resolution, selected) {
  // Return style or array of styles
  return new Style({...});
}
```

## Feature Picking

The provider encodes feature IDs into RGBA colors for efficient picking:

```javascript
// Click handler
const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);
handler.setInputAction(function(ev) {
  const ray = viewer.camera.getPickRay(ev.position);
  const cartesian = viewer.scene.globe.pick(ray, viewer.scene);
  
  if (cartesian) {
    // provider.pickFeature returns the feature at this position
    const feature = provider.pickFeature(
      cartesian.longitude,
      cartesian.latitude
    );
    
    if (feature) {
      console.log('Feature ID:', feature.id);
      console.log('Layer:', feature.layer);
      console.log('Properties:', feature.properties);
    }
  }
}, Cesium.ScreenSpaceEventType.LEFT_CLICK);
```

## Tile Servers

The provider works with any MVT tile server. Public examples:

- **OpenFreeMap**: `https://tiles.openfreemap.org/styles/liberty/{z}/{x}/{y}.mvt`
- **OSM France**: `https://tile.openstreetmap.fr/hot/{z}/{x}/{y}.pbf`

## License

Apache-2.0
