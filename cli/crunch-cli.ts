/* eslint-disable no-case-declarations */
import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { Connection } from "@solana/web3.js";
import { AnchorProvider, Wallet } from "@coral-xyz/anchor";
import { CrunchServiceWithContext } from "../app/services/crunch.service";

import { USDC_TOKEN } from "../app/constants_localnet";
import log from "../app/utils/logging";
import { Coordinator } from "../target/types/coordinator";
import { loadKeypair } from "../app/utils/keys";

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
// URLs for different networks
const NETWORKS = {
  localnet: "http://127.0.0.1:8899",
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
};

// Create a provider for the specified network
function createAnchorProvider(network = "devnet") {
  const connection = new Connection(NETWORKS[network], "confirmed");
  const walletWrapper = new Wallet(loadKeypair(wallet));

  return new AnchorProvider(connection, walletWrapper, {
    preflightCommitment: "confirmed",
  });
}

async function main() {
  log.info("using options", { network, command, wallet });
  const provider = createAnchorProvider(network);
  anchor.setProvider(provider);
  const coordinatorProgram = anchor.workspace
    .Coordinator as anchor.Program<Coordinator>;

  const crunchService = CrunchServiceWithContext({
    program: coordinatorProgram,
    USDC_TOKEN,
    COORDINATOR_KEYPAIR: COORDINATOR_KEYPAIR_FOR_CRUNCH,
  });

  switch (command) {
    case "create-crunch":
      const [slug, name, description] = args;
      await crunchService.createCrunch({
        slug,
        name,
        description,
      });
      break;
    case "register-cruncher":
      const [registerSlug, user] = args;
      await crunchService.registerCruncher(registerSlug, user);
      break;
    case "start-crunch":
      const [startSlug] = args;
      await crunchService.startCrunch(startSlug);
      break;
    case "deposit-reward":
      const [depositSlug, amount] = args;
      await crunchService.depositRewardUsdc(depositSlug, parseFloat(amount));
      break;
    case "end-crunch":
      const [endSlug] = args;
      await crunchService.endCrunch(endSlug);
      break;
    case "upload-leaderboard":
      const [uploadSlug, model, pointsStr] = args;
      const points = parseInt(pointsStr, 10);
      const entries = [
        {
          cruncher: COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
          position: 1,
          model,
          points,
          paidout: false,
          reward: points * 100,
        },
      ];
      await crunchService.uploadLeaderboard(uploadSlug, entries);
      break;
    case "payout-rewards":
      const [payoutSlug] = args;
      await crunchService.payoutRewards(payoutSlug);
      break;
    default:
      console.error("Unknown command");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
