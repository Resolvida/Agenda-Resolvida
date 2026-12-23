import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";

// Em dev, /api/v1 é encaminhado para a API (VITE_API_URL vazio => mesma origem + proxy).
export default defineConfig({
  server: {
    host: "::",
    port: 5173,
    proxy: {
      "/api": { target: process.env.API_PROXY_TARGET ?? "http://localhost:3333", changeOrigin: true },
      "/uploads": { target: process.env.API_PROXY_TARGET ?? "http://localhost:3333", changeOrigin: true },
    },
  },
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: { "@": path.resolve(__dirname, "./src") },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          query: ["@tanstack/react-query"],
        },
      },
    },
  },
});
