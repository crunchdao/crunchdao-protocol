/**
 * Git-style extension system for the Crunch CLI.
 *
 * This module allows the CLI to discover and execute external commands
 * that follow the naming convention `crunch-<command>`. This is similar
 * to how git discovers git-<command> executables.
 *
 * Extensions can be:
 * - Node.js scripts installed via npm
 * - Python scripts installed via pip (from crunch-cli package)
 * - Any executable in PATH with name `crunch-<command>`
 */

import { spawn, SpawnOptions } from "child_process";
import { existsSync, statSync, readdirSync } from "fs";
import { join, basename, dirname } from "path";
import chalk from "chalk";

export interface Extension {
  name: string;
  command: string;
  path: string;
  source: "path" | "npm" | "python";
  description?: string;
}

/**
 * Finds all directories in PATH
 */
function getPathDirectories(): string[] {
  const pathEnv = process.env.PATH || "";
  const separator = process.platform === "win32" ? ";" : ":";
  return pathEnv.split(separator).filter((dir) => dir.trim() !== "");
}

/**
 * Check if a file is executable
 */
function isExecutable(filePath: string): boolean {
  try {
    const stat = statSync(filePath);
    if (process.platform === "win32") {
      // On Windows, check if it has an executable extension
      return /\.(exe|cmd|bat|ps1)$/i.test(filePath) || stat.isFile();
    }
    // On Unix, check if the file has execute permission
    return stat.isFile() && (stat.mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

/**
 * Get the description from an extension if it supports --help
 */
async function getExtensionDescription(extPath: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const timeout = setTimeout(() => resolve(undefined), 1000);

    const child = spawn(extPath, ["--crunch-extension-info"], {
      stdio: ["pipe", "pipe", "pipe"],
    });

    let output = "";
    child.stdout?.on("data", (data) => {
      output += data.toString();
    });

    child.on("close", () => {
      clearTimeout(timeout);
      try {
        const info = JSON.parse(output);
        resolve(info.description);
      } catch {
        resolve(undefined);
      }
    });

    child.on("error", () => {
      clearTimeout(timeout);
      resolve(undefined);
    });
  });
}

/**
 * Discover all crunch-* extensions in PATH
 */
export function discoverExtensions(): Extension[] {
  const extensions: Extension[] = [];
  const seen = new Set<string>();
  const pathDirs = getPathDirectories();

  for (const dir of pathDirs) {
    if (!existsSync(dir)) continue;

    try {
      const files = readdirSync(dir);
      for (const file of files) {
        // Match crunch-* pattern (excluding crunch itself)
        const match = file.match(/^crunch-(.+?)(?:\.(exe|cmd|bat|ps1))?$/i);
        if (!match) continue;

        const commandName = match[1];
        if (seen.has(commandName)) continue; // First in PATH wins

        const filePath = join(dir, file);
        if (!isExecutable(filePath)) continue;

        seen.add(commandName);

        // Determine source based on path
        let source: Extension["source"] = "path";
        if (dir.includes("node_modules") || dir.includes("npm")) {
          source = "npm";
        } else if (dir.includes("python") || dir.includes("pip") || dir.includes("site-packages")) {
          source = "python";
        }

        extensions.push({
          name: commandName,
          command: `crunch ${commandName}`,
          path: filePath,
          source,
        });
      }
    } catch {
      // Skip directories we can't read
    }
  }

  return extensions.sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Find a specific extension by command name
 */
export function findExtension(commandName: string): Extension | null {
  const pathDirs = getPathDirectories();
  const extensionName = `crunch-${commandName}`;

  for (const dir of pathDirs) {
    if (!existsSync(dir)) continue;

    try {
      const files = readdirSync(dir);
      for (const file of files) {
        // Match exact name or with extensions on Windows
        const baseName = basename(file, ".exe")
          .replace(/\.(cmd|bat|ps1)$/i, "")
          .toLowerCase();
        if (baseName !== extensionName.toLowerCase()) continue;

        const filePath = join(dir, file);
        if (!isExecutable(filePath)) continue;

        // Determine source
        let source: Extension["source"] = "path";
        if (dir.includes("node_modules") || dir.includes("npm")) {
          source = "npm";
        } else if (dir.includes("python") || dir.includes("pip") || dir.includes("site-packages")) {
          source = "python";
        }

        return {
          name: commandName,
          command: `crunch ${commandName}`,
          path: filePath,
          source,
        };
      }
    } catch {
      // Skip directories we can't read
    }
  }

  return null;
}

/**
 * Execute an extension with the given arguments
 */
export function executeExtension(
  extension: Extension,
  args: string[],
  options?: {
    verbose?: boolean;
    timeout?: number;
    inheritEnv?: boolean;
  }
): Promise<number> {
  return new Promise((resolve, reject) => {
    const { verbose = false, timeout, inheritEnv = true } = options || {};

    if (verbose) {
      console.log(chalk.dim(`[extension] Executing: ${extension.path}`));
      console.log(chalk.dim(`[extension] Arguments: ${args.join(" ")}`));
    }

    const spawnOptions: SpawnOptions = {
      stdio: "inherit",
      env: inheritEnv ? { ...process.env, CRUNCH_PARENT: "1" } : undefined,
    };

    const child = spawn(extension.path, args, spawnOptions);

    let timeoutId: NodeJS.Timeout | undefined;
    if (timeout) {
      timeoutId = setTimeout(() => {
        child.kill("SIGTERM");
        reject(new Error(`Extension '${extension.name}' timed out after ${timeout}s`));
      }, timeout * 1000);
    }

    child.on("close", (code) => {
      if (timeoutId) clearTimeout(timeoutId);
      resolve(code ?? 0);
    });

    child.on("error", (err) => {
      if (timeoutId) clearTimeout(timeoutId);
      reject(new Error(`Failed to execute extension '${extension.name}': ${err.message}`));
    });
  });
}

/**
 * Format extensions for display
 */
export function formatExtensionList(extensions: Extension[]): string {
  if (extensions.length === 0) {
    return chalk.dim("  No extensions found");
  }

  const lines: string[] = [];

  // Group by source
  const grouped = {
    npm: extensions.filter((e) => e.source === "npm"),
    python: extensions.filter((e) => e.source === "python"),
    path: extensions.filter((e) => e.source === "path"),
  };

  const formatGroup = (title: string, exts: Extension[]) => {
    if (exts.length === 0) return;
    lines.push(`  ${chalk.dim(title)}`);
    for (const ext of exts) {
      lines.push(`    ${chalk.cyan(ext.name.padEnd(20))} ${chalk.dim(ext.path)}`);
    }
    lines.push("");
  };

  formatGroup("Node.js (npm):", grouped.npm);
  formatGroup("Python (pip):", grouped.python);
  formatGroup("PATH:", grouped.path);

  return lines.join("\n");
}

/**
 * Suggest similar commands when a command is not found
 */
export function suggestSimilarCommands(input: string, builtinCommands: string[]): string[] {
  // Combine commands and deduplicate
  const allCommands = [
    ...new Set([
      ...builtinCommands,
      ...discoverExtensions().map((e) => e.name),
    ]),
  ];

  // Simple Levenshtein distance for suggestions
  const levenshtein = (a: string, b: string): number => {
    const matrix: number[][] = [];
    for (let i = 0; i <= b.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= a.length; j++) {
      matrix[0][j] = j;
    }
    for (let i = 1; i <= b.length; i++) {
      for (let j = 1; j <= a.length; j++) {
        if (b.charAt(i - 1) === a.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }
    return matrix[b.length][a.length];
  };

  return allCommands
    .map((cmd) => ({ cmd, distance: levenshtein(input.toLowerCase(), cmd.toLowerCase()) }))
    .filter((item) => item.distance <= 3)
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 3)
    .map((item) => item.cmd);
}
