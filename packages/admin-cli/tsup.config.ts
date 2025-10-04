import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  target: "node18",
  noExternal: ["@crunchdao/shared-cli"],
  external: ["bigint-buffer", "@coral-xyz/anchor"],
});
