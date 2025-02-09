/* eslint-disable no-case-declarations */
import { Command } from "commander";
import * as anchor from "@coral-xyz/anchor";
import { PublicKey, Connection } from "@solana/web3.js";
import { AnchorProvider, IdlAccounts } from "@coral-xyz/anchor";
import {
  createStakingConfig,
  createStakingPool,
  getStakingConfig,
} from "../lib/services/staking.service";
import log from "../app/utils/logging";
import { Staking } from "../target/types/staking";
import { loadKeypair } from "../app/utils/keys";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
const program = new Command();
import { Coordinator } from "../target/types/coordinator";
import { CrunchServiceWithContext } from "../lib/services/crunch.service";
import { USDC_TOKEN as USDC_TOKEN_DEVNET } from "../app/constants_devnet";
import { USDC_TOKEN as USDC_TOKEN_LOCALNET } from "../app/constants_localnet";

program
  .name("staking-cli")
  .description("CLI to interact with the Staking service")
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
  log.info("Anchor wallet", provider.wallet.publicKey.toBase58());

  const stakingProgram = anchor.workspace.Staking as anchor.Program<Staking>;

  const coordinatorProgram = anchor.workspace
    .Coordinator as anchor.Program<Coordinator>;

  const USDC_TOKEN =
    network === "localnet" ? USDC_TOKEN_LOCALNET : USDC_TOKEN_DEVNET;

  const crunchService = CrunchServiceWithContext({
    program: coordinatorProgram,
    USDC_TOKEN,
  });

  switch (command) {
    case "createConfig":
      const [config] = args;
      try {
        const configParsed = JSON.parse(config);
        const stakingConfigParsed: StakingConfig = {
          bump: 255,
          crnchMint: new PublicKey(configParsed.crnchMint),
          stakingAdminAuthority: new PublicKey(
            configParsed.stakingAdminAuthority
          ),
        };

        log.info("Creating staking config", config);

        const tx = await createStakingConfig(
          stakingProgram,
          walletKeypair,
          stakingConfigParsed
        );
        log.info("Staking config created with transaction:", tx);
      } catch (error) {
        log.error("Error creating staking config:", error);
      }
      break;
    case "createPool":
      const [stakingAccount] = args;
      try {
        const tx = await createStakingPool(
          stakingProgram,
          walletKeypair,
          new PublicKey(stakingAccount)
        );
        log.info("Staking pool created with transaction:", tx);
      } catch (error) {
        log.error("Error creating staking pool:", error);
      }
      break;

    case "getConfig":
      try {
        const config = await getStakingConfig(stakingProgram);
        log.info("Staking config details:", config);
      } catch (error) {
        log.error("The Config is not set. Create the config first.");
      }
      break;

    case "distributeStakingRewards":
      const checkpoints =
        await crunchService.getCheckpointsForStakingRewardProcessing(10);
      log.info("Checkpoints:", checkpoints);

      // TODO: Get the emission parameters
      // TODO: Get the payout events

      // TODO: create the transaction to recalculate staking rewards and mark the checkpoint as processed

      break;

    default:
      log.error("Unknown command:", command);
      break;
  }
}

main().catch((error) => {
  log.error("Error executing command:", error);
});
