import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["index.ts", "commands/**/*.ts", "utils/**/*.ts"],
  format: ["cjs"],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
});