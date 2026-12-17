import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const API = `http://localhost:${process.env.API_PORT || 3001}`;

export default defineConfig({
  plugins: [react()],
  build: { manifest: true }, // máy chủ tra tên tệp của từng mẫu để tải sớm (server/assets.mjs)
  css: {
    postcss: {},
  },
  server: {
    port: 5173,
    host: true,
    proxy: {
      '/api': API,
      '/uploads': API,
    },
  },
});
