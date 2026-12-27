import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // What the website and the app have in common
  resolve: {
    alias: { "@shared": decodeURIComponent(new URL("../shared", import.meta.url).pathname) },
    // The hooks in there have no React of their own
    dedupe: ["react"],
  },
  server: {
    fs: { allow: [".."] },
    proxy: {
      // ws: live voice goes through the same path
      "/api": { target: "http://localhost:8000", ws: true },
      // The pages that links sent to friends open
      "/pay": "http://localhost:8000",
      "^/i/": "http://localhost:8000",
    },
  },
});
