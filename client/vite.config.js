import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/postcss'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
  ],
  esbuild: {
    pure: ['console.log', 'console.debug', 'console.info', 'console.trace'],
  },
  css: {
    postcss: {
      plugins: [
        tailwindcss(),
      ],
    },
  },
  server: {
    port: 5003,
  },
})
