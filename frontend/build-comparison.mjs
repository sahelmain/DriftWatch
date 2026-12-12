import { build } from "vite";

await build({
  base: "./",
  build: {
    outDir: "dist/compare",
    copyPublicDir: false,
    sourcemap: false,
    rollupOptions: { input: "comparison.html" },
  },
});
