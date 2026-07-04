import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Isolate the genuinely heavy, page-specific dependencies into their
        // own chunks so they're only fetched when a route that needs them is
        // actually visited (combined with the route-level lazy() splitting
        // in App.tsx) — rather than bundled into every page's payload.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('recharts')) return 'charts';
          if (id.includes('@tsparticles')) return 'particles';
          if (id.includes('react-grid-layout') || id.includes('react-resizable')) return 'grid-layout';
          if (id.includes('socket.io-client') || id.includes('engine.io-client')) return 'realtime';
          if (id.includes('react-dom') || id.includes('/react/') || id.includes('react-router') || id.includes('react-redux') || id.includes('@reduxjs')) return 'vendor';
          return undefined;
        },
      },
    },
  },
})
