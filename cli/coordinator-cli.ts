/* eslint-disable no-case-declarations */
import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { PublicKey, Connection } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import {
  registerCoordinator,
  approveCoordinator,
  getCoordinator,
  createCoordinatorConfig,
} from "../app/services/coordinator.service";
import log from "../app/utils/logging";
import { Coordinator } from "../target/types/coordinator";
import { loadKeypair } from "../app/utils/keys";
import { createAnchorProvider } from "./utils";

import { USDC_TOKEN } from "../app/constants_localnet";
type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

const program = new Command();

program
  .name("coordinator-cli")
  .description("CLI to interact with the Coordinator service")
  .option("-n, --network <network>", "Solana network to use", "localnet")
  .option("-c, --command <command>", "Command to execute")
  .option("-w, --wallet <wallet>", "Path to wallet keypair")
  .argument("[args...]", "Arguments for the command")
  .version("1.0.0");

program.parse(process.argv);

const { network, command, wallet } = program.opts();
const args = program.args;

async function main() {
  log.info("Using options", { network, command, wallet });
  const provider = createAnchorProvider(network, wallet);
  anchor.setProvider(provider);

  log.info("Anchor wallet", provider.wallet.publicKey.toBase58());

  const coordinatorProgram = anchor.workspace
    .Coordinator as anchor.Program<Coordinator>;

  switch (command) {
    case "createConfig":
      const [config] = args;
      try {
        const coordinatorConfigParsed = JSON.parse(config);
        log.info(
          "Creating coordinator config",
          config,
          walletKeypair.publicKey,
          coordinatorConfigParsed.foundationWallet,
          coordinatorConfigParsed.burnWallet
        );

        if (
          !coordinatorConfigParsed.foundationWallet ||
          !coordinatorConfigParsed.burnWallet
        ) {
          log.error("Foundation wallet or burn wallet is not provided");
          return;
        }

        const coordinatorConfig: CoordinatorConfig = {
          bump: 0,
          coordinatorAdminAuthority: walletKeypair.publicKey,
          rewardProgramAuthority: walletKeypair.publicKey,
          slashCustody: walletKeypair.publicKey,
          usdcMint: USDC_TOKEN,
          burnMarginPercentage: coordinatorConfigParsed.burnMarginPercentage,
          foundationMarginPercentage:
            coordinatorConfigParsed.foundationMarginPercentage,
          foundationWallet: loadKeypair(
            coordinatorConfigParsed.foundationWallet
          ).publicKey,
          burnWallet: loadKeypair(coordinatorConfigParsed.burnWallet).publicKey,
        };

        const tx = await createCoordinatorConfig(
          coordinatorProgram,
          coordinatorConfig
        );
        log.info("Coordinator config created with transaction:", tx);
      } catch (error) {
        log.error("Error creating coordinator config:", error);
      }
      break;
    case "register":
      const [name] = args;
      try {
        const tx = await registerCoordinator(
          coordinatorProgram,
          walletKeypair,
          name
        );
        log.info("Coordinator registered with transaction:", tx);
      } catch (error) {
        log.error("Error registering coordinator:", error);
      }
      break;

    case "approve":
      const [signer, coordinator] = args;
      try {
        const tx = await approveCoordinator(
          coordinatorProgram,
          new PublicKey(signer),
          new PublicKey(coordinator)
        );
        log.info("Coordinator approved with transaction:", tx);
      } catch (error) {
        log.error("Error approving coordinator:", error);
      }
      break;

    case "get":
      const [owner] = args;
      try {
        const coordinator = await getCoordinator(
          coordinatorProgram,
          new PublicKey(owner)
        );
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
