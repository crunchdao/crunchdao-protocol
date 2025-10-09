import * as anchor from "@coral-xyz/anchor";
import { PublicKey, Transaction } from "@solana/web3.js";
import { loadKeypair } from "@crunchdao/shared-cli";
import { rejectCoordinator, requestAirdrop } from "@crunchdao/sdk";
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
import { CoordinatorPoolIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupProgram, signRemotePayer } from "./spec.utils";

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const TEMP_ADMIN_AUTHORITY_KEYPAIR = loadKeypair("./accounts/user.json");
const { USDC_TOKEN } = getNetworkConstants("localnet");

const coordinatorAddress = new PublicKey(CoordinatorPoolIDL.address);

describe("staking pool tests", () => {
  let poolProgram;
  let adminCoordinatorProgram;
  let tempAdminProgram;
  let wallet;
  let crunchService: CrunchService;
  let crunchServiceWithAuthorityWallet;

  beforeAll(async () => {
    poolProgram = await setupCoordinatorPoolProgram(AUTHORITY_KEYPAIR);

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
    const foundationWallet = new PublicKey("7Ru2AVcGzW44nkFc8TzmB4Jx6KNR2TwsJBaetHhDX5mu");
    //const burnWallet = new PublicKey("EDBhET4dRigLm2A9EFamCwyqQBUDL8vWm4BYgd7E5Vki");
    await initializeCoordinatorPool(poolProgram, new PublicKey("7Ru2AVcGzW44nkFc8TzmB4Jx6KNR2TwsJBaetHhDX5mu"), new anchor.BN(10000));
  }, 30000);

});
