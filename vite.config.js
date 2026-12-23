import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  optimizeDeps: {
    include: ['three', 'three/addons/loaders/GLTFLoader.js'],
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
      // The game's dev server, so both apps share one origin and session.
      '/badminton': {
        target: 'http://localhost:5181',
        changeOrigin: true,
        ws: true,
      },
    },
  },
})
