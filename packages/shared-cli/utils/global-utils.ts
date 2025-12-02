import chalk from "chalk";
import {
  getCoordinatorConfig,
  getCoordinatorConfigAddress,
  getStakingConfig,
  getCoordinatorPoolConfig,
} from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";
import { formatAddressWithLink } from "./address-utils";
import { createTable } from "./table-utils";
import { PublicKey } from "@solana/web3.js";

export async function displayCoordinatorConfig(program: any, network: string): Promise<void> {
  try {
    log.info("Fetching coordinator configuration...");
    const coordinatorConfig = await getCoordinatorConfig(program);
    const mainTable = createTable({ colWidths: [30, 40] });

    // Display as a table
    mainTable.push(
      [
        chalk.yellow("Config Address"),
        formatAddressWithLink(getCoordinatorConfigAddress(program).toBase58(), network),
      ],
      [chalk.yellow("Bump"), coordinatorConfig.bump.toString()],
      [
        chalk.yellow("Admin Authority"),
        formatAddressWithLink(coordinatorConfig.coordinatorAdminAuthority.toBase58(), network),
      ],
      //[chalk.yellow("Reward Program Authority"), formatAddressWithLink(coordinatorConfig.rewardProgramAuthority.toBase58(), network)],
      //[chalk.yellow("Slash Custody"), formatAddressWithLink(coordinatorConfig.slashCustody.toBase58(), network)],
      [
        chalk.yellow("USDC Mint"),
        formatAddressWithLink(coordinatorConfig.usdcMint.toBase58(), network),
      ],
      [chalk.yellow("Burn Margin %"), coordinatorConfig.burnMarginPercentage.toString()],
      [
        chalk.yellow("Foundation Margin %"),
        coordinatorConfig.foundationMarginPercentage.toString(),
      ],
      [chalk.yellow("Claim Expiry Seconds"), coordinatorConfig.claimExpirySeconds.toString()],
      [
        chalk.yellow("Foundation Wallet"),
        formatAddressWithLink(coordinatorConfig.foundationWallet.toBase58(), network),
      ],
      [
        chalk.yellow("Proposed Admin Authority"),
        coordinatorConfig.proposedCoordinatorAdminAuthority
          ? formatAddressWithLink(
              coordinatorConfig.proposedCoordinatorAdminAuthority.toBase58(),
              network
            )
          : "None",
      ]
    );

    console.log(mainTable.toString());
  } catch (error) {
    log.error("Error fetching coordinator config:", error);
  }
}

export async function displayStakingConfig(program: any, network: string): Promise<void> {
  try {
    log.info("Fetching staking configuration...");
    const stakingConfig = await getStakingConfig(program);

    // Derive the config PDA address
    const [configAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from("staking_config")],
      program.programId
    );

    const mainTable = createTable({ colWidths: [35, 50] });

    // Display as a table
    mainTable.push(
      [chalk.yellow("Config Address"), formatAddressWithLink(configAddress.toBase58(), network)],
      [chalk.yellow("Bump"), stakingConfig.bump.toString()],
      [
        chalk.yellow("CRNCH Mint"),
        formatAddressWithLink(stakingConfig.crnchMint.toBase58(), network),
      ],
      [
        chalk.yellow("Staking Admin Authority"),
        formatAddressWithLink(stakingConfig.stakingAdminAuthority.toBase58(), network),
      ],
      [
        chalk.yellow("Proposed Staking Admin Authority"),
        stakingConfig.proposedStakingAdminAuthority
          ? formatAddressWithLink(stakingConfig.proposedStakingAdminAuthority.toBase58(), network)
          : "None",
      ],
      [
        chalk.yellow("Pool Authority"),
        formatAddressWithLink(stakingConfig.poolAuthority.toBase58(), network),
      ],
      [
        chalk.yellow("CRNCH Governance Realm"),
        formatAddressWithLink(stakingConfig.crnchGovernanceRealm.toBase58(), network),
      ]
    );

    console.log(mainTable.toString());
  } catch (error) {
    log.error("Error fetching staking config:", error);
  }
}

export async function displayCoordinatorPoolConfig(program: any, network: string): Promise<void> {
  try {
    log.info("Fetching coordinator pool configuration...");
    const poolConfig = await getCoordinatorPoolConfig(program);

    // Derive the config PDA address
    const [configAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from("coordinator_pool_config")],
      program.programId
    );

    const mainTable = createTable({ colWidths: [35, 50] });

    // Display as a table
    mainTable.push(
      [chalk.yellow("Config Address"), formatAddressWithLink(configAddress.toBase58(), network)],
      [
        chalk.yellow("Coordinator Pool Data"),
        formatAddressWithLink(poolConfig.coordinatorPoolData.toBase58(), network),
      ],
      [
        chalk.yellow("Reward Program Authority"),
        formatAddressWithLink(poolConfig.rewardProgramAuthority.toBase58(), network),
      ],
      [
        chalk.yellow("Proposed Reward Program Authority"),
        poolConfig.proposedRewardProgramAuthority
          ? formatAddressWithLink(poolConfig.proposedRewardProgramAuthority.toBase58(), network)
          : "None",
      ],
      [chalk.yellow("CRNCH Mint"), formatAddressWithLink(poolConfig.crnchMint.toBase58(), network)],
      [chalk.yellow("Base Emission"), poolConfig.baseEmission.toString()],
      [
        chalk.yellow("Coordinator Min Activation Selfstake"),
        poolConfig.coordinatorMinActivationSelfstake.toString(),
      ],
      [
        chalk.yellow("Coordinator Min Crunch Stake"),
        poolConfig.coordinatorMinCrunchStake.toString(),
      ],
      [
        chalk.yellow("Coordinator Max Effective Stake"),
        poolConfig.coordinatorMaxEffectiveStake.toString(),
      ],
      [
        chalk.yellow("Coordinator Fund Pct"),
        poolConfig.coordinatorFundPct.toString(),
      ],
      [chalk.yellow("Staker Fund Pct"), poolConfig.stakerFundPct.toString()]
    );

    console.log(mainTable.toString());
  } catch (error) {
    log.error("Error fetching coordinator pool config:", error);
  }
}
