#!/usr/bin/env node
import { Command } from "commander";
import { addConfigCommands } from "../../../shared/index";
import { CreateCommand } from "./commands/create";
import { StartCommand } from "./commands/start";
import { AddressCommand } from "./commands/address";
import { CheckpointCommand } from "./commands/checkpoint";
import { CruncherCommand } from "./commands/cruncher";
import { ModelCommand } from "./commands/model";
import { RewardCommand } from "./commands/reward";
import { ClaimCommand } from "./commands/claim";
import { EndCommand } from "./commands/end";
import { DrainCommand } from "./commands/drain";
import { MarginCommand } from "./commands/margin";
import { GetCommand } from "./commands/get";
import packageJson from "../package.json";

// Helper function to handle async command execution with proper exit codes
function handleAsyncCommand<T extends any[]>(commandFn: (...args: T) => Promise<void>) {
  return async (...args: T) => {
    try {
      await commandFn(...args);
    } catch (error) {
      console.error("Error:", error);
      process.exit(1);
    }
  };
}

const program = new Command();

program
  .name("crunch-cli")
  .description("CrunchDAO Crunch Management CLI")
  .version(packageJson.version)
  .option("-n, --network <network>", "Solana network to use")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output")
  .option("-c, --cruncher-fee-payer <path>", "Path to cruncher fee payer keypair");

// Add shared config commands
addConfigCommands(program);

// Add create command
program
  .command("create")
  .description("Create a new crunch")
  .argument("<name>", "Name of the crunch")
  .argument("<payoutAmount>", "Payout amount")
  .argument("<maxModelsPerCruncher>", "Maximum models per cruncher")
  .action(
    handleAsyncCommand(async (name, payoutAmount, maxModelsPerCruncher) => {
      const cmd = new CreateCommand(program.opts());
      await cmd.execute(name, payoutAmount, maxModelsPerCruncher);
    })
  );

// Add start command
program
  .command("start")
  .description("Start a crunch")
  .argument("<crunchName>", "Name of the crunch to start")
  .action(
    handleAsyncCommand(async (crunchName) => {
      const cmd = new StartCommand(program.opts());
      await cmd.execute(crunchName);
    })
  );

// Add address command
program
  .command("address")
  .description("Get crunch address")
  .argument("<name>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (name) => {
      const cmd = new AddressCommand(program.opts());
      await cmd.execute(name);
    })
  );

// Add get command
program
  .command("get")
  .description("Get crunch account details")
  .argument("<name>", "Name of the crunch")
  .action(
    handleAsyncCommand(async (name) => {
      const cmd = new GetCommand(program.opts());
      await cmd.execute(name);
    })
  );

// Add checkpoint commands
const checkpointCommand = program.command("checkpoint").description("Checkpoint operations");

checkpointCommand
  .command("initialize")
  .description("Initialize a checkpoint")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<prizeFileName>", "Prize file name")
  .option("--dryrun", "Dry run mode")
  .action(async (crunchName, prizeFileName, options) => {
    const cmd = new CheckpointCommand(program.opts());
    await cmd.initialize(crunchName, prizeFileName, options.dryrun);
  });

checkpointCommand
  .command("get-current")
  .description("Get current checkpoint")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new CheckpointCommand(program.opts());
    await cmd.getCurrent(crunchName);
  });

checkpointCommand
  .command("get-address")
  .description("Get checkpoint address")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<checkpointIndex>", "Checkpoint index")
  .action(async (crunchName, checkpointIndex) => {
    const cmd = new CheckpointCommand(program.opts());
    await cmd.getAddress(crunchName, checkpointIndex);
  });

// Add cruncher commands
const cruncherCommand = program.command("cruncher").description("Cruncher operations");

cruncherCommand
  .command("create")
  .description("Create a cruncher")
  .argument("<name>", "Name of the cruncher")
  .action(async (name) => {
    const cmd = new CruncherCommand(program.opts());
    await cmd.create(name);
  });

cruncherCommand
  .command("register")
  .description("Register as a cruncher")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherName>", "Name of the cruncher")
  .action(async (crunchName, cruncherName) => {
    const cmd = new CruncherCommand(program.opts());
    await cmd.register(crunchName, cruncherName);
  });

cruncherCommand
  .command("get-address")
  .description("Get cruncher address")
  .argument("<name>", "Name of the cruncher")
  .action(async (name) => {
    const cmd = new CruncherCommand(program.opts());
    await cmd.getAddress(name);
  });

cruncherCommand
  .command("get")
  .description("Get cruncher info")
  .argument("<walletAddress>", "Wallet address of the cruncher")
  .action(async (walletAddress) => {
    const cmd = new CruncherCommand(program.opts());
    await cmd.get(walletAddress);
  });

cruncherCommand
  .command("list")
  .description("List crunchers")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new CruncherCommand(program.opts());
    await cmd.list(crunchName);
  });

cruncherCommand
  .command("get-claim-record")
  .description("Get claim record for cruncher")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<cruncherWalletAddress>", "Wallet address of the cruncher")
  .action(async (crunchName, cruncherWalletAddress) => {
    const cmd = new CruncherCommand(program.opts());
    await cmd.getClaimRecord(crunchName, cruncherWalletAddress);
  });

cruncherCommand
  .command("get-claimable-checkpoints")
  .description("Get claimable checkpoints for cruncher")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new CruncherCommand(program.opts());
    await cmd.getClaimableCheckpoints(crunchName);
  });

// Add model commands
const modelCommand = program.command("model").description("Model operations");

modelCommand
  .command("add")
  .description("Add a model")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<modelId>", "Model ID")
  .argument("<submissionId>", "Submission ID")
  .argument("<resourceId>", "Resource ID")
  .argument("<hardwareType>", "Hardware type")
  .argument("<desiredState>", "Desired state")
  .option("--skip-signature", "Skip model signing")
  .action(
    async (crunchName, modelId, submissionId, resourceId, hardwareType, desiredState, options) => {
      const cmd = new ModelCommand(program.opts());
      await cmd.add(
        crunchName,
        modelId,
        submissionId,
        resourceId,
        hardwareType,
        desiredState,
        options.skipSignature || false
      );
    }
  );

modelCommand
  .command("update")
  .description("Update model results")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<modelId>", "Model ID")
  .argument("<updateData>", "Update data as JSON string")
  .option("--skip-signature", "Skip model signing")
  .action(async (crunchName, modelId, updateData, options) => {
    const cmd = new ModelCommand(program.opts());
    await cmd.update(crunchName, modelId, updateData, options.skipSignature || false);
  });

modelCommand
  .command("get")
  .description("Get model info")
  .argument("<modelId>", "Model ID")
  .action(
    handleAsyncCommand(async (modelId) => {
      const cmd = new ModelCommand(program.opts());
      await cmd.get(modelId);
    })
  );

modelCommand
  .command("get-crunch-models")
  .description("Get all models for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new ModelCommand(program.opts());
    await cmd.getCrunchModels(crunchName);
  });

// Add reward command
program
  .command("deposit-reward")
  .description("Deposit reward for a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .argument("<amount>", "Amount to deposit")
  .action(async (crunchName, amount) => {
    const cmd = new RewardCommand(program.opts());
    await cmd.deposit(crunchName, amount);
  });

// Add claim command
program
  .command("claim")
  .description("Claim open checkpoints")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new ClaimCommand(program.opts());
    await cmd.claimCheckpoints(crunchName);
  });

// Add end command
program
  .command("end")
  .description("End a crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new EndCommand(program.opts());
    await cmd.execute(crunchName);
  });

// Add drain command
program
  .command("drain")
  .description("Drain USDC from crunch")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new DrainCommand(program.opts());
    await cmd.execute(crunchName);
  });

// Add margin commands
const marginCommand = program.command("margin").description("Margin operations");

marginCommand
  .command("payout")
  .description("Payout margin")
  .argument("<crunchName>", "Name of the crunch")
  .action(async (crunchName) => {
    const cmd = new MarginCommand(program.opts());
    await cmd.payout(crunchName);
  });

// Global error handlers
process.on("uncaughtException", (error) => {
  console.error("Uncaught exception:", error);
  process.exit(1);
});

process.on("unhandledRejection", (reason) => {
  console.error("Unhandled rejection:", reason);
  process.exit(1);
});

program.parse(process.argv);

if (!process.argv.slice(2).length) {
  program.outputHelp();
}
