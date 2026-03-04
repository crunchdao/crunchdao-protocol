import { execFileSync } from "child_process";
import path from "path";

describe("crunch-cli command registry", () => {
  it("does not expose init-workspace", () => {
    const repoRoot = path.resolve(__dirname, "../../..");
    const helpOutput = execFileSync(
      "yarn",
      ["-s", "tsx", "./packages/unified-cli/src/index.ts", "--help"],
      {
        cwd: repoRoot,
        encoding: "utf-8",
      }
    );

    expect(helpOutput).not.toContain("init-workspace");
    expect(helpOutput).toContain("coordinator");
  });
});
