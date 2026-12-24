import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const web = path.resolve(import.meta.dirname, "../..");
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  css: { postcss: web },
  resolve: { alias: { "@": path.join(web, "src") } },
  server: { fs: { allow: [path.resolve(web, "../..")] } },
});
