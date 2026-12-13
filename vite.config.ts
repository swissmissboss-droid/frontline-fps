import { defineConfig } from "vite";

export default defineConfig({
  base: "/frontline-fps/",
  build: {
    target: "es2022",
    outDir: "dist",
    sourcemap: false
  }
});