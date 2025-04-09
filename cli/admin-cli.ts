/* eslint-disable no-case-declarations */
import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import {
  approveCoordinator,
  createCoordinatorConfig,
  getCoordinatorConfigAddress,
  setupMarginATAs,
  updateClaimExpirySeconds,
} from "../lib/services/coordinator.service";
import log from "../app/utils/logging";
import { Coordinator } from "../target/types/coordinator";
import { loadKeypair } from "../app/utils/keys";
import { setLevel } from "../lib/utils/logging";
import { createAnchorProvider } from "./utils";
import { getConstantIntValue } from "../lib/utils/idlutils";

setLevel("debug");

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

const program = new Command();

program
  .name("admin-cli")
  .description("CLI to interact with the Coordinator service as an admin")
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
  log.info("Using options", network, command, wallet);
  const provider = createAnchorProvider(network, wallet);

  anchor.setProvider(provider);

  log.info("Anchor wallet", provider.wallet.publicKey.toBase58());

  const coordinatorProgram = anchor.workspace.Coordinator as anchor.Program<Coordinator>;
  log.info("Program address", coordinatorProgram.programId.toBase58());

  switch (command) {
    case "createConfig":
      const [config] = args;
      const walletKeypair = (coordinatorProgram.provider as AnchorProvider).wallet;
      try {
        const coordinatorConfigParsed = JSON.parse(config);
        log.info(
          "Creating coordinator config",
          config,
          walletKeypair.publicKey.toBase58(),
          coordinatorConfigParsed.foundationWallet,
          coordinatorConfigParsed.burnWallet,
          coordinatorConfigParsed.usdcMint,
          coordinatorConfigParsed.claimExpirySeconds
        );

        if (!coordinatorConfigParsed.foundationWallet || !coordinatorConfigParsed.burnWallet) {
          log.error("Foundation wallet or burn wallet is not provided");
          return;
        }

        const maxBurnMarginPercentage = getConstantIntValue(
          coordinatorProgram,
          "maxBurnMarginPercentage"
        );

        const maxFoundationMarginPercentage = getConstantIntValue(
          coordinatorProgram,
          "maxFoundationMarginPercentage"
        );

        if (
          coordinatorConfigParsed.burnMarginPercentage > maxBurnMarginPercentage ||
          coordinatorConfigParsed.foundationMarginPercentage > maxFoundationMarginPercentage
        ) {
          log.error("Burn margin percentage or foundation margin percentage is too high");
          return;
        }

        log.info("usdcMint usdcMint", coordinatorConfigParsed.usdcMint);

        const coordinatorConfig: CoordinatorConfig = {
          bump: 0,
          coordinatorAdminAuthority: walletKeypair.publicKey,
          proposedCoordinatorAdminAuthority: null,
          rewardProgramAuthority: walletKeypair.publicKey,
          slashCustody: walletKeypair.publicKey,
          usdcMint: new PublicKey(coordinatorConfigParsed.usdcMint),
          burnMarginPercentage: coordinatorConfigParsed.burnMarginPercentage,
          foundationMarginPercentage: coordinatorConfigParsed.foundationMarginPercentage,
          foundationWallet: loadKeypair(coordinatorConfigParsed.foundationWallet).publicKey,
          burnWallet: loadKeypair(coordinatorConfigParsed.burnWallet).publicKey,
          claimExpirySeconds: coordinatorConfigParsed.claimExpirySeconds,
        };

        log.info("Coordinator config", coordinatorConfig);

        const tx = await createCoordinatorConfig(coordinatorProgram, coordinatorConfig);
        log.info("Coordinator config created with transaction:", tx);
        log.info(
          "Coordinator config created on address:",
          getCoordinatorConfigAddress(coordinatorProgram).toBase58()
        );
      } catch (error) {
        log.error("Error creating coordinator config:", error);
      }
      break;
    case "approve":
      const [coordinator] = args;
      log.info("Approving coordinator", coordinator);
      try {
        const tx = await approveCoordinator(coordinatorProgram, new PublicKey(coordinator));
        log.info("Coordinator approved with transaction:", tx);
      } catch (error) {
        log.error("Error approving coordinator:", error);
      }
      break;
    case "setup-margin-atas":
      log.info("Setting up margin atas");
      try {
        const tx = await setupMarginATAs(coordinatorProgram);
        log.info("Margin atas setup");
      } catch (error) {
        log.error("Error setting up margin atas:", error);
      }
      break;
    case "update-claim-expiry":
      const [expiry] = args;
      log.info("Updating config claim expiry", expiry);
      try {
        const tx = await updateClaimExpirySeconds(coordinatorProgram, parseInt(expiry));
        log.info("Coordinator claim expiry updated with transaction:", tx);
      } catch (error) {
        log.error("Error updating coordinator claim expiry:", error);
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
