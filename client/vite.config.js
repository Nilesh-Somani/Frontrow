import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (
            id.includes("react-dom") ||
            id.includes("react-router") ||
            /[\\/]node_modules[\\/]react[\\/]/.test(id) ||
            id.includes("scheduler")
          ) {
            return "vendor-react";
          }
          if (
            id.includes("@reduxjs/toolkit") ||
            id.includes("react-redux") ||
            /[\\/]node_modules[\\/]redux[\\/]/.test(id)
          ) {
            return "vendor-redux";
          }
          if (id.includes("lucide-react")) {
            return "vendor-lucide";
          }
          if (id.includes("@dnd-kit")) {
            return "vendor-dndkit";
          }
          if (id.includes("react-icons") || id.includes("@heroicons")) {
            return "vendor-icons";
          }
          if (id.includes("zxcvbn")) {
            return "vendor-zxcvbn";
          }
          if (id.includes("jsqr")) {
            return "vendor-jsqr";
          }
          if (id.includes("@simplewebauthn")) {
            return "vendor-webauthn";
          }
          if (id.includes("axios")) {
            return "vendor-axios";
          }
        },
      },
    },
  },
});
