import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    lib: {
      entry: 'src/index.js',
      name: 'PbfImageryProvider',
      formats: ['es', 'cjs'],
      fileName: (format) => `pbf-imagery-provider.${format}.js`
    },
    rollupOptions: {
      // Externalize dependencies that should not be bundled
      external: ['cesium', 'ol', 'ol/style/Style', 'ol/style/Stroke', 'ol/style/Fill', 'ol/style/Text', 'ol/style/Icon', 'ol/style/Circle'],
      output: {
        globals: {
          cesium: 'Cesium',
          ol: 'ol'
        }
      }
    }
  },
  server: {
    port: 3000
  }
});
