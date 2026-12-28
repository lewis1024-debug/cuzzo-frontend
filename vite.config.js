import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('react') || id.includes('scheduler')) return 'react-vendor'
          if (id.includes('react-router')) return 'router-vendor'
          if (id.includes('socket.io')) return 'socket-vendor'
          if (id.includes('framer-motion')) return 'motion-vendor'
          if (id.includes('react-easy-crop')) return 'crop-vendor'
          if (id.includes('lucide-react') || id.includes('react-icons')) return 'icons-vendor'
          if (id.includes('react-toastify')) return 'toast-vendor'
          if (id.includes('axios')) return 'http-vendor'
          return 'vendor'
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
  },
})