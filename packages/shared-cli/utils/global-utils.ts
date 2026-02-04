import {
  getCoordinatorConfig,
  getCoordinatorConfigAddress,
  getStakingConfig,
  getCoordinatorPoolConfig,
  COORDINATOR_POOL_CONFIG,
} from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";
import { formatAddressWithLink } from "./address-utils";
import { createTable } from "./table-utils";
import { PublicKey } from "@solana/web3.js";
import { tableHeader } from "./colors";

export async function displayCoordinatorConfig(program: any, network: string): Promise<void> {
  try {
    log.info("Fetching coordinator configuration...");
    const coordinatorConfig = await getCoordinatorConfig(program);
    const mainTable = createTable({ colWidths: [30, 40] });

    // Display as a table
    mainTable.push(
      [
        tableHeader("Config Address"),
        formatAddressWithLink(getCoordinatorConfigAddress(program).toBase58(), network),
      ],
      [tableHeader("Bump"), coordinatorConfig.bump.toString()],
      [
        tableHeader("Admin Authority"),
        formatAddressWithLink(coordinatorConfig.coordinatorAdminAuthority.toBase58(), network),
      ],
      //[tableHeader("Reward Program Authority"), formatAddressWithLink(coordinatorConfig.rewardProgramAuthority.toBase58(), network)],
      //[tableHeader("Slash Custody"), formatAddressWithLink(coordinatorConfig.slashCustody.toBase58(), network)],
      [
        tableHeader("USDC Mint"),
        formatAddressWithLink(coordinatorConfig.usdcMint.toBase58(), network),
      ],
      [tableHeader("Burn Margin %"), coordinatorConfig.burnMarginPercentage.toString()],
      [tableHeader("Foundation Margin %"), coordinatorConfig.foundationMarginPercentage.toString()],
      [tableHeader("Claim Expiry Seconds"), coordinatorConfig.claimExpirySeconds.toString()],
      [
        tableHeader("Foundation Wallet"),
        formatAddressWithLink(coordinatorConfig.foundationWallet.toBase58(), network),
      ],
      [
        tableHeader("Proposed Admin Authority"),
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
      [tableHeader("Config Address"), formatAddressWithLink(configAddress.toBase58(), network)],
      [tableHeader("Bump"), stakingConfig.bump.toString()],
      [
        tableHeader("CRNCH Mint"),
        formatAddressWithLink(stakingConfig.crnchMint.toBase58(), network),
      ],
      [
        tableHeader("Staking Admin Authority"),
        formatAddressWithLink(stakingConfig.stakingAdminAuthority.toBase58(), network),
      ],
      [
        tableHeader("Proposed Staking Admin Authority"),
        stakingConfig.proposedStakingAdminAuthority
          ? formatAddressWithLink(stakingConfig.proposedStakingAdminAuthority.toBase58(), network)
          : "None",
      ],
      [
        tableHeader("Pool Authority"),
        formatAddressWithLink(stakingConfig.poolAuthority.toBase58(), network),
      ],
      [
        tableHeader("CRNCH Governance Realm"),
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
      [Buffer.from(COORDINATOR_POOL_CONFIG)],
      program.programId
    );

    const mainTable = createTable({ colWidths: [35, 50] });

    // Display as a table
    mainTable.push(
      [tableHeader("Config Address"), formatAddressWithLink(configAddress.toBase58(), network)],
      [
        tableHeader("Coordinator Pool Data"),
        formatAddressWithLink(poolConfig.coordinatorPoolData.toBase58(), network),
      ],
      [
        tableHeader("Reward Program Authority"),
        formatAddressWithLink(poolConfig.rewardProgramAuthority.toBase58(), network),
      ],
      [
        tableHeader("Proposed Reward Program Authority"),
        poolConfig.proposedRewardProgramAuthority
          ? formatAddressWithLink(poolConfig.proposedRewardProgramAuthority.toBase58(), network)
          : "None",
      ],
      [tableHeader("CRNCH Mint"), formatAddressWithLink(poolConfig.crnchMint.toBase58(), network)],
      [tableHeader("Base Emission"), poolConfig.baseEmission.toString()],
      [
        tableHeader("Coordinator Min Activation Selfstake"),
        poolConfig.coordinatorMinActivationSelfstake.toString(),
      ],
      [
        tableHeader("Coordinator Min Active Stake"),
        poolConfig.coordinatorMinActiveStake.toString(),
      ],
      [
        tableHeader("Coordinator Max Effective Stake"),
        poolConfig.coordinatorMaxEffectiveStake.toString(),
      ],
      [tableHeader("Coordinator Fund Pct"), poolConfig.coordinatorFundPct.toString()],
      [tableHeader("Staker Fund Pct"), poolConfig.stakerFundPct.toString()]
    );

    console.log(mainTable.toString());
  } catch (error) {
    log.error("Error fetching coordinator pool config:", error);
  }
}
