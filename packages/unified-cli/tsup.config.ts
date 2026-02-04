import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  dts: false, // Disabled due to commander version mismatch between local and root
  splitting: false,
  sourcemap: true,
  clean: true,
  target: "node18",
  noExternal: ["@crunchdao/shared-cli"],
  external: ["bigint-buffer", "@coral-xyz/anchor"],
});
