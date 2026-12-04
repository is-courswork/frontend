import { svelte } from '@sveltejs/vite-plugin-svelte'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [tailwindcss(), svelte()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      strictPort: true,
      proxy: {
        '/api/core': {
          target: env.API_PROXY_TARGET || 'https://airlines.arhr.tech',
          changeOrigin: true,
        },
        '/api/simulation': {
          target:
            env.SIMULATION_PROXY_TARGET ||
            env.API_PROXY_TARGET ||
            'https://airlines.arhr.tech',
          changeOrigin: true,
        },
      },
    },
  }
})
