import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/utils/index.ts", "src/model-sign.ts"],
  format: ["cjs", "esm"],
  dts: false, // Generate declarations separately with tsc to get declaration maps
  splitting: false,
  sourcemap: true,
  clean: true,
  platform: "browser",
  shims: true,
  noExternal: ["@solana/web3.js"],
  outDir: "dist",
  esbuildOptions(options) {
    options.mainFields = ["browser", "module", "main"];
    options.conditions = ["browser", "import", "module", "default"];
    options.define = {
      ...options.define,
      global: "globalThis",
    };
  },
});
