import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["cjs"],
  dts: false, // Generate declarations separately with tsc to get declaration maps
  splitting: false,
  sourcemap: true,
  clean: true,
  target: "node18",
  noExternal: ["@crunchdao/shared-cli"],
  external: ["bigint-buffer", "@coral-xyz/anchor"],
});
