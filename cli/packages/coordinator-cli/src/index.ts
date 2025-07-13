#!/usr/bin/env node
import { Command } from "commander";
import { addConfigCommands } from "../../../shared/index";
import { RegisterCommand } from "./commands/register";
import { GetCommand } from "./commands/get";
import { GetConfigCommand } from "./commands/get-config";
import packageJson from "../package.json";

const program = new Command();

program
  .name("crunch-coordinator")
  .description("CrunchDAO Coordinator CLI")
  .version(packageJson.version)
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output");

program
  .command("register")
  .description("Register coordinator")
  .argument("<name>", "Coordinator name")
  .action(async (name) => {
    const opts = program.opts();
    const cmd = new RegisterCommand(opts);
    await cmd.execute(name);
  });

program
  .command("get")
  .description("Get coordinator details")
  .argument("<owner>", "Owner address")
  .action(async (owner) => {
    const opts = program.opts();
    const cmd = new GetCommand(opts);
    await cmd.execute(owner);
  });

program
  .command("get-config")
  .description("Get coordinator config")
  .action(async () => {
    const opts = program.opts();
    const cmd = new GetConfigCommand(opts);
    await cmd.execute();
  });

// Add shared config commands
addConfigCommands(program);

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}