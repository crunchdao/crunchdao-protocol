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
  updateCoordinatorUsdcMint,
  getCoordinatorConfig,
  getCoordinatorConfigAddress,
} from "../lib/services/coordinator.service";
import log from "../app/utils/logging";
import { Coordinator } from "../target/types/coordinator";
import { loadKeypair } from "../app/utils/keys";
import { setLevel } from "../lib/utils/logging";

setLevel("debug");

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

// URLs for different networks
const NETWORKS = {
  localnet: "http://127.0.0.1:8899",
  devnet: "https://api.devnet.solana.com",
  mainnet: "https://api.mainnet-beta.solana.com",
};

const walletKeypair = loadKeypair(wallet);
log.info("Wallet keypair", walletKeypair.publicKey.toBase58());

// Create a provider for the specified network
function createAnchorProvider() {
  log.info("Creating anchor provider for network", NETWORKS[network], network);
  const connection = new Connection(NETWORKS[network], "confirmed");
  const walletWrapper = new anchor.Wallet(walletKeypair);

  return new AnchorProvider(connection, walletWrapper, {
    preflightCommitment: "confirmed",
  });
}

async function main() {
  log.info("Using options", { network, command, wallet });
  const provider = createAnchorProvider();
  anchor.setProvider(provider);

  log.info("Anchor wallet", provider.wallet.publicKey.toBase58());

  const coordinatorProgram = anchor.workspace
    .Coordinator as anchor.Program<Coordinator>;
  log.info("Program address", coordinatorProgram.programId.toBase58());

  switch (command) {
    case "createConfig":
      const [config] = args;
      try {
        const coordinatorConfigParsed = JSON.parse(config);
        log.info(
          "Creating coordinator config",
          config,
          walletKeypair.publicKey.toBase58(),
          coordinatorConfigParsed.foundationWallet,
          coordinatorConfigParsed.burnWallet,
          coordinatorConfigParsed.usdcMint
        );

        if (
          !coordinatorConfigParsed.foundationWallet ||
          !coordinatorConfigParsed.burnWallet
        ) {
          log.error("Foundation wallet or burn wallet is not provided");
          return;
        }

        log.info("usdcMint usdcMint", coordinatorConfigParsed.usdcMint);

        const coordinatorConfig: CoordinatorConfig = {
          bump: 0,
          coordinatorAdminAuthority: walletKeypair.publicKey,
          rewardProgramAuthority: walletKeypair.publicKey,
          slashCustody: walletKeypair.publicKey,
          usdcMint: new PublicKey(coordinatorConfigParsed.usdcMint),
          burnMarginPercentage: coordinatorConfigParsed.burnMarginPercentage,
          foundationMarginPercentage:
            coordinatorConfigParsed.foundationMarginPercentage,
          foundationWallet: loadKeypair(
            coordinatorConfigParsed.foundationWallet
          ).publicKey,
          burnWallet: loadKeypair(coordinatorConfigParsed.burnWallet).publicKey,
        };

        log.info("Coordinator config", coordinatorConfig);

        const tx = await createCoordinatorConfig(
          coordinatorProgram,
          coordinatorConfig
        );
        log.info("Coordinator config created with transaction:", tx);
        log.info(
          "Coordinator config created on address:",
          getCoordinatorConfigAddress(coordinatorProgram).toBase58()
        );
      } catch (error) {
        log.error("Error creating coordinator config:", error);
      }
      break;
    case "getConfig":
      const coordinatorConfig = await getCoordinatorConfig(coordinatorProgram);
      log.info("Coordinator config:", coordinatorConfig);
      //log the fields
      log.info("Coordinator config bump:", coordinatorConfig.bump);
      log.info(
        "Coordinator config coordinatorAdminAuthority:",
        coordinatorConfig.coordinatorAdminAuthority.toBase58()
      );
      log.info(
        "Coordinator config rewardProgramAuthority:",
        coordinatorConfig.rewardProgramAuthority.toBase58()
      );
      log.info(
        "Coordinator config slashCustody:",
        coordinatorConfig.slashCustody.toBase58()
      );
      log.info(
        "Coordinator config usdcMint:",
        coordinatorConfig.usdcMint.toBase58()
      );
      log.info(
        "Coordinator config burnMarginPercentage:",
        coordinatorConfig.burnMarginPercentage
      );
      log.info(
        "Coordinator config foundationMarginPercentage:",
        coordinatorConfig.foundationMarginPercentage
      );
      log.info(
        "Coordinator config foundationWallet:",
        coordinatorConfig.foundationWallet.toBase58()
      );
      log.info(
        "Coordinator config burnWallet:",
        coordinatorConfig.burnWallet.toBase58()
      );

      break;
    case "updateUSDCMint":
      const [usdcMint] = args;
      try {
        const tx = await updateCoordinatorUsdcMint(
          coordinatorProgram,
          new PublicKey(usdcMint)
        );
        log.info("Coordinator USDC mint updated with transaction:", tx);
      } catch (error) {
        log.error("Error updating coordinator USDC mint:", error);
      }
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

    case "approve":
      const [coordinator] = args;
      log.info("Approving coordinator", coordinator);
      try {
        const tx = await approveCoordinator(
          coordinatorProgram,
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
