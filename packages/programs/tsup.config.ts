import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs", "esm"],
  dts: false, // Generate declarations separately with tsc to get declaration maps
  splitting: false,
  sourcemap: true,
  clean: true,
});
