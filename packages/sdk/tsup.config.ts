import { defineConfig } from "tsup";

const isBrowserBuild = process.env.BUILD_TARGET === "browser";

export default defineConfig({
  entry: ["src/index.ts", "src/utils/index.ts"],
  format: ["cjs", "esm"],
  dts: true,
  splitting: false,
  sourcemap: true,
  clean: true,
  external: ["bigint-buffer"],
  platform: isBrowserBuild ? "browser" : "node",
  shims: true,
  noExternal: isBrowserBuild ? ["@solana/web3.js"] : undefined,
  outDir: isBrowserBuild ? "dist/browser" : "dist",
  esbuildOptions(options) {
    if (isBrowserBuild) {
      options.mainFields = ["browser", "module", "main"];
      options.conditions = ["browser", "import", "module", "default"];
    }
  },
});
