import { Command } from "commander";
import chalk from "chalk";
import { execSync } from "child_process";
import * as fs from "fs";
import * as path from "path";
import { applyStyledHelp, helpStyles } from "../shared/help-formatter";

const TEMPLATE_REPO = "crunchdao/coordinator-node-starter";
const TEMPLATE_BRANCH = "node-starter";
const BASE_DIR = "base";

const SLUG_TOKEN = "starter-challenge";
const MODULE_TOKEN = "starter_challenge";

const BINARY_EXTENSIONS = new Set([
  ".pyc",
  ".pyo",
  ".so",
  ".dylib",
  ".whl",
  ".tar",
  ".gz",
  ".zip",
  ".png",
  ".jpg",
  ".pdf",
]);

function isValidSlug(name: string): boolean {
  return /^[a-z0-9]+(-[a-z0-9]+)*$/.test(name);
}

function replaceInFile(filePath: string, replacements: Map<string, string>): void {
  if (BINARY_EXTENSIONS.has(path.extname(filePath))) return;
  let content: string;
  try {
    content = fs.readFileSync(filePath, "utf-8");
  } catch {
    return;
  }
  let updated = content;
  for (const [from, to] of replacements) {
    updated = updated.split(from).join(to);
  }
  if (updated !== content) {
    fs.writeFileSync(filePath, updated, "utf-8");
  }
}

function replaceInTree(dir: string, replacements: Map<string, string>): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "__pycache__" || entry.name === ".git") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      replaceInTree(fullPath, replacements);
    } else if (entry.isFile()) {
      replaceInFile(fullPath, replacements);
    }
  }
}

function cloneTemplate(dest: string): void {
  const tmpClone = dest + ".__clone__";

  try {
    execSync(
      `git clone --depth 1 --branch ${TEMPLATE_BRANCH} --filter=blob:none --sparse ` +
        `https://github.com/${TEMPLATE_REPO}.git ${tmpClone}`,
      { stdio: "pipe" }
    );
    execSync(`git -C ${tmpClone} sparse-checkout set ${BASE_DIR}`, { stdio: "pipe" });

    // Move only base/ contents to dest
    const baseDir = path.join(tmpClone, BASE_DIR);
    if (!fs.existsSync(baseDir)) {
      throw new Error(`Template missing ${BASE_DIR}/ directory`);
    }
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(baseDir)) {
      fs.renameSync(path.join(baseDir, entry), path.join(dest, entry));
    }
  } finally {
    fs.rmSync(tmpClone, { recursive: true, force: true });
  }
}

export const initWorkspaceCommand = applyStyledHelp(
  new Command("init-workspace")
    .description("Initialize a new local crunch development environment")
    .argument("<name>", "Challenge slug (e.g. btc-trader)")
    .option("-f, --force", "Overwrite existing workspace")
    .option("-o, --output <dir>", "Output directory (default: current directory)")
    .addHelpText(
      "after",
      `
${helpStyles.heading("Examples:")}
  ${chalk.gray("$")} crunch-cli init-workspace my-challenge
  ${chalk.gray("$")} crunch-cli init-workspace btc-trader --output ./workspaces

${helpStyles.heading("Output:")}
  <name>/
  ├── node/          ${chalk.dim("← competition infrastructure")}
  ├── challenge/     ${chalk.dim("← participant package")}
  └── Makefile       ${chalk.dim("← make deploy / verify-e2e")}

${helpStyles.heading("Documentation:")}
  ${helpStyles.url("https://github.com/crunchdao/coordinator-node-starter")}
`
    )
    .action((name: string, options: { force?: boolean; output?: string }) => {
      if (!isValidSlug(name)) {
        console.error(
          chalk.red(
            `Invalid name "${name}". Use lowercase slug format (letters, numbers, single dashes).`
          )
        );
        process.exit(1);
      }

      const dest = path.join(path.resolve(options.output || "."), name);

      if (fs.existsSync(dest)) {
        if (!options.force) {
          console.error(chalk.red(`Already exists: ${dest}. Use --force to overwrite.`));
          process.exit(1);
        }
        fs.rmSync(dest, { recursive: true });
      }

      console.log(chalk.gray(`Cloning template...`));
      try {
        cloneTemplate(dest);
      } catch (error) {
        console.error(chalk.red(`Failed to clone template: ${error}`));
        process.exit(1);
      }

      const mod = name.replace(/-/g, "_");
      replaceInTree(
        dest,
        new Map([
          [SLUG_TOKEN, name],
          [MODULE_TOKEN, mod],
        ])
      );

      // Rename Python package directory
      const oldPkg = path.join(dest, "challenge", MODULE_TOKEN);
      const newPkg = path.join(dest, "challenge", mod);
      if (fs.existsSync(oldPkg) && oldPkg !== newPkg) {
        fs.renameSync(oldPkg, newPkg);
      }

      console.log();
      console.log(chalk.green(`✅ Created ${dest}`));
      console.log();
      console.log(`  cd ${dest}`);
      console.log(`  make deploy`);
    })
);
