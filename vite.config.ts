import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
  },
  build: {
    target: 'es2022',
    // Keep initial bundle under 30 MB (Requirement 1.3)
    chunkSizeWarningLimit: 30720, // 30 MB in kB
    rollupOptions: {
      output: {
        manualChunks: {
          babylon: ['@babylonjs/core'],
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'node',
  },
  assetsInclude: ['**/*.glb', '**/*.ktx2', '**/*.gltf'],
});
