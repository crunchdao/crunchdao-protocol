/**
 * Bridge to Python CLI commands.
 *
 * This module handles delegation of Python-implemented commands
 * to the crunch-py CLI.
 */

import { spawn, spawnSync } from "child_process";
import chalk from "chalk";
const CRUNCH_PY_COMMAND = "crunch";

// Commands that are implemented in Python
export const PYTHON_COMMANDS = ["model"];

/**
 * Check if crunch-py is installed
 */
export function isPythonCliInstalled(): boolean {
  try {
    const result = spawnSync(CRUNCH_PY_COMMAND, ["--version"], {
      stdio: "pipe",
      encoding: "utf-8",
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

/**
 * Execute a Python CLI command
 */
export async function executePythonCommand(args: string[]): Promise<number> {
  // First check if crunch-py is installed
  if (!isPythonCliInstalled()) {
    console.error(chalk.red("\nError: Python CLI not installed.\n"));
    console.error("The " + chalk.cyan("model") + " command requires the Python CLI companion.");
    console.error("");
    console.error("Install with: " + chalk.cyan("pip install crunch-cli"));
    console.error("");
    return 1;
  }

  return new Promise((resolve) => {
    console.log("Executing:", [CRUNCH_PY_COMMAND, ...args].join(" "));
    const child = spawn(CRUNCH_PY_COMMAND, args, {
      stdio: "inherit",
    });

    child.on("close", (code) => resolve(code ?? 0));
    child.on("error", (err) => {
      console.error(chalk.red("Error:"), err.message);
      resolve(1);
    });
  });
}

/**
 * Check if a command should be delegated to Python
 */
export function isPythonCommand(command: string): boolean {
  return PYTHON_COMMANDS.includes(command);
}
