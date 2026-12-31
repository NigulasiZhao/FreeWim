import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  base: '/views/overtime_leave_query/',
  build: {
    outDir: '../FreeWim/FreeWim/wwwroot/views/overtime_leave_query',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          echarts: ['echarts']
        }
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5299',
        changeOrigin: true
      }
    }
  }
});
