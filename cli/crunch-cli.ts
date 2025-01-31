/* eslint-disable no-case-declarations */
import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import {
  CrunchServiceWithContext,
  DesiredState,
  HardwareType,
} from "../app/services/crunch.service";

import {
  USDC_TOKEN as USDC_TOKEN_LOCALNET,
  COORDINATOR_KEYPAIR,
} from "../app/constants_localnet";
import { USDC_TOKEN as USDC_TOKEN_DEVNET } from "../app/constants_devnet";

import log from "../app/utils/logging";
import { Coordinator } from "../target/types/coordinator";
import { createAnchorProvider } from "./utils";

const program = new Command();

program
  .version("0.1.0")
  .description("CLI for Crunch lifecycle operations")
  .option("-n, --network <network>", "Solana network to use", "localnet")
  .option("-c, --command <command>", "Command to execute")
  .option("-w, --wallet <wallet>", "Wallet keypair")
  .argument("[args...]", "Arguments for the command");

program.parse(process.argv);

const network = program.opts().network;
const command = program.opts().command;
const wallet = program.opts().wallet;

const args = program.args;

async function main() {
  log.info("using options", { network, command, wallet });
  const provider = createAnchorProvider(network, wallet);
  anchor.setProvider(provider);
  const coordinatorProgram = anchor.workspace
    .Coordinator as anchor.Program<Coordinator>;

  const USDC_TOKEN =
    network === "localnet" ? USDC_TOKEN_LOCALNET : USDC_TOKEN_DEVNET;

  const crunchService = CrunchServiceWithContext({
    program: coordinatorProgram,
    USDC_TOKEN,
    COORDINATOR_KEYPAIR: COORDINATOR_KEYPAIR,
  });

  switch (command) {
    case "create-crunch":
      const [name, description, payoutAmount] = args;
      await crunchService.createCrunch({
        name,
        description,
        payoutAmount: parseInt(payoutAmount, 10),
      });
      break;
    case "start-crunch": {
      const [crunchAddress] = args;
      const tx = await crunchService.startCrunch(new PublicKey(crunchAddress));
      log.info("Started crunch", tx);
      break;
    }
    case "create-cruncher": {
      const [name] = args;
      const tx = await crunchService.createCruncher(name);
      log.info("Created cruncher", tx);
      break;
    }
    case "register-cruncher": {
      const [crunchAddress] = args;
      const anchorWallet = provider.wallet as anchor.Wallet;
      const tx = await crunchService.registerCruncher(
        anchorWallet.publicKey,
        new PublicKey(crunchAddress)
      );
      log.info("Registered cruncher", tx);
      break;
    }
    case "add-model": {
      const anchorWallet = provider.wallet as anchor.Wallet;
      const [
        crunchAddress,
        modelId,
        modelName,
        submissionId,
        resourceId,
        hardwareType,
        desiredState,
      ] = args;

      const tx = await crunchService.addModel(
        anchorWallet.publicKey,
        new PublicKey(crunchAddress),
        modelId,
        modelName,
        submissionId,
        resourceId,
        hardwareType as HardwareType,
        desiredState as DesiredState
      );
      log.info("Added model", tx);
      break;
    }
    case "update-model": {
      const anchorWallet = provider.wallet as anchor.Wallet;
      const [crunchAddress, model_id, valueToUpdate] = args;
      const argsToUpdate = JSON.parse(valueToUpdate);
      const tx = await crunchService.updateModel(
        anchorWallet.publicKey,
        new PublicKey(crunchAddress),
        model_id,
        argsToUpdate.submissionId ?? null,
        argsToUpdate.resourceId ?? null,
        (argsToUpdate.desiredState as DesiredState | null) ?? null
      );
      log.info("Updated model", tx);
      break;
    }
    case "get-model": {
      const [modelId] = args;
      const anchorWallet = provider.wallet as anchor.Wallet;
      const cruncher = await crunchService.getCruncher(anchorWallet.publicKey);
      const model = await crunchService.getModel(
        new PublicKey(cruncher.address),
        modelId
      );
      log.info("Model", model);
      break;
    }
    case "get-crunch-models": {
      const [crunchAddress] = args;
      const crunchModels = await crunchService.getCrunchModels(
        new PublicKey(crunchAddress)
      );
      log.info("Crunch models", crunchModels, crunchModels.account.models);
      break;
    }
    case "deposit-reward": {
      const [crunchAddress, amount] = args;
      await crunchService.depositRewardUsdc(
        new PublicKey(crunchAddress),
        parseFloat(amount)
      );
      break;
    }
    case "end-crunch": {
      const [crunchAddress] = args;
      await crunchService.endCrunch(new PublicKey(crunchAddress));
      break;
    }
    case "upload-leaderboard": {
      const [crunchAddress, cruncherKey, model, pointsStr] = args.slice(1);
      const points = parseInt(pointsStr, 10);
      const entries = [
        {
          cruncher: new PublicKey(cruncherKey),
          position: 1,
          model,
          points,
          paidout: false,
          reward: points * 100,
        },
      ];
      await crunchService.uploadLeaderboard(
        new PublicKey(crunchAddress),
        entries
      );
      break;
    }
    case "payout-rewards": {
      const [crunchAddress] = args;
      await crunchService.payoutRewards(new PublicKey(crunchAddress));
      break;
    }
    default:
      console.error("Unknown command");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
