import { defineConfig } from "tsup";

export default defineConfig({
  entry: [
    "index.ts",
    "commands/**/*.ts",
    "utils/**/*.ts",
    "setup/**/*.ts",
    "output/**/*.ts",
    "config/**/*.ts",
    "providers/**/*.ts",
  ],
  format: ["cjs", "esm"],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  external: ["bigint-buffer", "@coral-xyz/anchor"],
});
