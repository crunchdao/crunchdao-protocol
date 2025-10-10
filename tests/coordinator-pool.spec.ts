import * as anchor from "@coral-xyz/anchor";
import { PublicKey, Transaction } from "@solana/web3.js";
import { loadKeypair } from "@crunchdao/shared-cli";
import { createStakingConfig, rejectCoordinator, requestAirdrop, StakingConfig } from "@crunchdao/sdk";
import {
  getNetworkConstants,
  log,
  waitForConfirmation,
} from "@crunchdao/sdk";
import {
  initializeCoordinatorPool,
} from "@crunchdao/sdk";
import { CoordinatorPoolIDL, CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupProgram, signRemotePayer } from "./spec.utils";
import { Program, AnchorProvider } from "@coral-xyz/anchor";
import { assert } from "console";

log.setLevel("info");

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const { CRNCH_TOKEN } = getNetworkConstants("localnet");
const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");

describe("staking pool tests", () => {
  let poolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let adminCoordinatorProgram;
  let tempAdminProgram;
  let wallet;

  beforeAll(async () => {
    poolProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    provider = anchor.AnchorProvider.env();

    /*wallet = (adminCoordinatorProgram.provider as anchor.AnchorProvider).wallet;
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      AUTHORITY_KEYPAIR.publicKey,
      1
    );*/
  });

  it("sets up a staking config", async () => {
    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
      stakingAdminAuthority: AUTHORITY_KEYPAIR.publicKey,
      crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
    };
    const tx = await createStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
    log.debug("created staking config", tx);
  }, 30000);

  it("Initializes the CoordinatorPool zero copy account and sets the initial epoch in it", async () => {

    const tx = await initializeCoordinatorPool(poolProgram, new PublicKey("7Ru2AVcGzW44nkFc8TzmB4Jx6KNR2TwsJBaetHhDX5mu"), new anchor.BN(10000));

    await waitForConfirmation(tx, poolProgram.provider.connection);

    const coordinatorPoolConfig = await poolProgram.account.coordinatorPoolConfig.all();
    log.debug("coordinatorPoolConfig", coordinatorPoolConfig);
    assert(coordinatorPoolConfig.length === 1);

    const coordinatorPoolData = await poolProgram.account.coordinatorPoolData.all();
    log.debug("coordinatorPoolData", coordinatorPoolData);
    assert(coordinatorPoolData.length === 1);
    const poolData = coordinatorPoolData[0].account;
    assert(Number(poolData.lastUpdatedEpoch) > 0);
  }, 30000);

  it("sets up the coordinator pool data for a coordinator", async () => {
    // First we need to create the staking config
    log.debug("Coordinator Pool Program accounts before", poolProgram);
  }, 30000);

});
