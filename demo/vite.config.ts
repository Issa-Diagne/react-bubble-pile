import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Relative base: the built demo works from any folder, GitHub Pages included.
export default defineConfig({ plugins: [react()], base: "./" });
