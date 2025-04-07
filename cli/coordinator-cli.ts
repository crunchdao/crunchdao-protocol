/* eslint-disable no-case-declarations */
import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { IdlAccounts } from "@coral-xyz/anchor";
import {
  registerCoordinator,
  getCoordinator,
  getCoordinatorConfig,
  getCoordinatorConfigAddress,
  getCoordinatorAddress,
} from "../lib/services/coordinator.service";
import log from "../app/utils/logging";
import { Coordinator } from "../target/types/coordinator";
import { loadKeypair } from "../app/utils/keys";
import { setLevel } from "../lib/utils/logging";
import { createAnchorProvider } from "./utils";

setLevel("debug");

const program = new Command();

program
  .name("coordinator-cli")
  .description("CLI to interact with the Coordinator service as a coordinator")
  .option("-n, --network <network>", "Solana network to use", "localnet")
  .option("-c, --command <command>", "Command to execute")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .option("-l, --loglevel <loglevel>", "Log level for program output", "info")
  .argument("[args...]", "Arguments for the command")
  .version("1.0.0");

program.parse(process.argv);

const { network, command, wallet, loglevel } = program.opts();
setLevel(loglevel);

const args = program.args;

const walletKeypair = loadKeypair(wallet);
log.info("Wallet keypair", walletKeypair.publicKey.toBase58());

async function main() {
  log.info("Using options", { network, command, wallet });
  const provider = createAnchorProvider(network, wallet);
  anchor.setProvider(provider);

  log.info("Anchor wallet", provider.wallet.publicKey.toBase58());

  const coordinatorProgram = anchor.workspace.Coordinator as anchor.Program<Coordinator>;
  log.info("Program address", coordinatorProgram.programId.toBase58());

  switch (command) {
    case "getConfig":
      const coordinatorConfig = await getCoordinatorConfig(coordinatorProgram);
      const output = {
        address: getCoordinatorConfigAddress(coordinatorProgram).toBase58(),
        bump: coordinatorConfig.bump,
        coordinatorAdminAuthority: coordinatorConfig.coordinatorAdminAuthority.toBase58(),
        rewardProgramAuthority: coordinatorConfig.rewardProgramAuthority.toBase58(),
        slashCustody: coordinatorConfig.slashCustody.toBase58(),
        usdcMint: coordinatorConfig.usdcMint.toBase58(),
        burnMarginPercentage: coordinatorConfig.burnMarginPercentage,
        foundationMarginPercentage: coordinatorConfig.foundationMarginPercentage,
        claimExpirySeconds: coordinatorConfig.claimExpirySeconds,
        foundationWallet: coordinatorConfig.foundationWallet.toBase58(),
        proposedCoordinatorAdminAuthority:
          coordinatorConfig.proposedCoordinatorAdminAuthority?.toBase58(),
      };
      console.log(JSON.stringify(output, null, 2));
      break;
    case "register":
      const [name] = args;
      try {
        const tx = await registerCoordinator(coordinatorProgram, name);
        log.info("Coordinator registered with transaction:", tx);
      } catch (error) {
        log.error("Error registering coordinator:", error);
      }
      break;
    case "get":
      const [owner] = args;
      try {
        const coordinator = await getCoordinator(coordinatorProgram, new PublicKey(owner));
        log.info("Coordinator details:", coordinator);
      } catch (error) {
        log.error("Error fetching coordinator:", error);
      }
      break;

    default:
      log.error("Unknown command:", command);
      break;
  }
}

main().catch((error) => {
  log.error("Error executing command:", error);
});
