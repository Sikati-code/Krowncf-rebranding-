import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"
import { inspectAttr } from 'kimi-plugin-inspect-react'
import ogPrerender from './og-prerender'

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [inspectAttr(), react(), ogPrerender()],
  server: {
    port: 3000,
    proxy: {
      '/kcf-proxy': {
        target: 'https://krowncf.com',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/kcf-proxy/, ''),
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
