import * as anchor from "@coral-xyz/anchor";
import { PublicKey, Transaction } from "@solana/web3.js";
import { loadKeypair } from "@crunchdao/shared-cli";
import { createStakingConfig, rejectCoordinator, requestAirdrop, StakingConfig } from "@crunchdao/sdk";
import {
  getNetworkConstants,
  CrunchService,
  CrunchServiceWithContext,
  log,
  waitForConfirmation,
} from "@crunchdao/sdk";
import {
  initializeCoordinatorPool,
} from "@crunchdao/sdk";
import { CoordinatorPoolIDL, Staking, StakingIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupProgram, signRemotePayer } from "./spec.utils";
import { Program, AnchorProvider } from "@coral-xyz/anchor";

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const TEMP_ADMIN_AUTHORITY_KEYPAIR = loadKeypair("./accounts/user.json");
const { USDC_TOKEN } = getNetworkConstants("localnet");
const { CRNCH_TOKEN } = getNetworkConstants("localnet");
const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");


const coordinatorAddress = new PublicKey(CoordinatorPoolIDL.address);

describe("staking pool tests", () => {
  let poolProgram;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let adminCoordinatorProgram;
  let tempAdminProgram;
  let wallet;
  let crunchService: CrunchService;
  let crunchServiceWithAuthorityWallet;

  beforeAll(async () => {
    poolProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    provider = anchor.AnchorProvider.env();

    crunchService = CrunchServiceWithContext({
      program: poolProgram,
    });

    /*wallet = (adminCoordinatorProgram.provider as anchor.AnchorProvider).wallet;
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      AUTHORITY_KEYPAIR.publicKey,
      1
    );*/
  });

  it("Setup and update Config", async () => {
    // First we need to create the staking config
    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
      stakingAdminAuthority: AUTHORITY_KEYPAIR.publicKey,
      crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
    };

    const tx = await createStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
    log.info("created staking config", tx);
    
    const foundationWallet = new PublicKey("7Ru2AVcGzW44nkFc8TzmB4Jx6KNR2TwsJBaetHhDX5mu");
    //const burnWallet = new PublicKey("EDBhET4dRigLm2A9EFamCwyqQBUDL8vWm4BYgd7E5Vki");
    await initializeCoordinatorPool(poolProgram, new PublicKey("7Ru2AVcGzW44nkFc8TzmB4Jx6KNR2TwsJBaetHhDX5mu"), new anchor.BN(10000));
  }, 30000);

});
