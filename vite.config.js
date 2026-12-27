import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'NEXT_PUBLIC_TURNSTILE_SITE_KEY')

  return {
    plugins: [react()],
    define: {
      'import.meta.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY': JSON.stringify(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ''),
    },
    server: {
      host: '127.0.0.1',
    },
  }
})