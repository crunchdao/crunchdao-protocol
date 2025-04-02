import * as anchor from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";

import { COORDINATOR_KEYPAIR, USDC_TOKEN, USER_KEYPAIR } from "../app/constants_localnet";
import { loadKeypair } from "../app/utils/keys";
import { requestAirdrop } from "../app/utils/utils";
import log, { setLevel } from "../lib/utils/logging";

import {
  approveCoordinator,
  registerCoordinator,
  getCoordinator,
  getCoordinatorAddress,
  getCoordinatorConfig,
  getActiveCoordinator,
  rejectCoordinator,
} from "../lib/services/coordinator.service";
import { getPrizes, setupProgram, signRemotePayer } from "./spec.utils";
import { CrunchService, CrunchServiceWithContext } from "../lib/services/crunch.service";
import { usdcInLowestDenomination } from "../lib/utils/utils";
import { getOrCreateAssociatedTokenAccount } from "@solana/spl-token";
import { CruncherService, CruncherServiceWithContext } from "../lib/services/cruncher.service";

//setLevel("info");

// eslint-disable-next-line @typescript-eslint/no-require-imports
const IDL = require("../target/idl/coordinator.json");

export const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
export const TEMP_ADMIN_AUTHORITY_KEYPAIR = loadKeypair("./accounts/user.json");

const coordinatorAddress = new PublicKey(IDL.address);

describe("coordinator", () => {
  let coordinatorProgram;
  let adminCoordinatorProgram;
  let tempAdminProgram;
  let wallet;
  let crunchService: CrunchService;
  let crunchServiceWithAuthorityWallet;
  let cruncherServiceWithUserWallet: CruncherService;

  beforeAll(async () => {
    // 4xnqER ...
    adminCoordinatorProgram = await setupProgram(AUTHORITY_KEYPAIR);
    // AKo4w2 ...
    tempAdminProgram = await setupProgram(TEMP_ADMIN_AUTHORITY_KEYPAIR);
    // 2VfSp ....
    coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR);

    crunchService = CrunchServiceWithContext({
      program: coordinatorProgram,
    });

    crunchServiceWithAuthorityWallet = CrunchServiceWithContext({
      program: adminCoordinatorProgram,
    });

    let currentSignRemotePayer = signRemotePayer;
    const programWithUserKeypair = await setupProgram(USER_KEYPAIR);
    cruncherServiceWithUserWallet = CruncherServiceWithContext({
      program: programWithUserKeypair,
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
    });

    wallet = (adminCoordinatorProgram.provider as anchor.AnchorProvider).wallet;
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      AUTHORITY_KEYPAIR.publicKey,
      1
    );
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      TEMP_ADMIN_AUTHORITY_KEYPAIR.publicKey,
      1
    );
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      COORDINATOR_KEYPAIR.publicKey,
      1
    );
  });

  it("Setup and update Config", async () => {
    const foundationWallet = new PublicKey("7Ru2AVcGzW44nkFc8TzmB4Jx6KNR2TwsJBaetHhDX5mu");
    const burnWallet = new PublicKey("EDBhET4dRigLm2A9EFamCwyqQBUDL8vWm4BYgd7E5Vki");
    const config = await getCoordinatorConfig(adminCoordinatorProgram);
    expect(config.coordinatorAdminAuthority).toEqual(AUTHORITY_KEYPAIR.publicKey);
    expect(config.usdcMint.toBase58()).toEqual(USDC_TOKEN.toBase58());
    expect(config.burnMarginPercentage).toEqual(10);
    expect(config.foundationMarginPercentage).toEqual(10);
    expect(config.foundationWallet.toBase58()).toEqual(foundationWallet.toBase58());
    expect(config.burnWallet.toBase58()).toEqual(burnWallet.toBase58());

    //////////////////////////
    // Change Admin Authority
    //////////////////////////
    log.info("calling updateCoordinatorAuthority", wallet.publicKey.toBase58());
    await adminCoordinatorProgram.methods
      .proposeCoordinatorAuthority(TEMP_ADMIN_AUTHORITY_KEYPAIR.publicKey)
      .rpc();

    const configChanged = await getCoordinatorConfig(adminCoordinatorProgram);

    expect(configChanged.proposedCoordinatorAdminAuthority).toEqual(
      TEMP_ADMIN_AUTHORITY_KEYPAIR.publicKey
    );

    await expect(
      async () => await adminCoordinatorProgram.methods.acceptCoordinatorAuthority().rpc()
    ).rejects.toThrow("OnlyProposedAdminCanAccept");

    await tempAdminProgram.methods.acceptCoordinatorAuthority().rpc();

    //////////////////////////
    // WRONG AUTHORITY TESTS
    //////////////////////////

    await expect(
      async () =>
        await adminCoordinatorProgram.methods
          .proposeCoordinatorAuthority(AUTHORITY_KEYPAIR.publicKey)
          .rpc()
    ).rejects.toThrow("OnlyAdminAllowed");

    // Change Admin Authority with wrong authority
    await expect(
      async () =>
        await adminCoordinatorProgram.methods
          .proposeCoordinatorAuthority(AUTHORITY_KEYPAIR.publicKey)
          .rpc()
    ).rejects.toThrow("OnlyAdminAllowed");

    // Change burn margin percentage with wrong authority
    await expect(
      async () => await adminCoordinatorProgram.methods.updateBurnMarginPercentage(9).rpc()
    ).rejects.toThrow("OnlyAdminAllowed");

    // Change foundation margin percentage with wrong authority
    await expect(
      async () => await adminCoordinatorProgram.methods.updateFoundationMarginPercentage(9).rpc()
    ).rejects.toThrow("OnlyAdminAllowed");

    // Change foundation wallet with wrong authority
    await expect(
      async () =>
        await adminCoordinatorProgram.methods.updateFoundationWallet(wallet.publicKey).rpc()
    ).rejects.toThrow("OnlyAdminAllowed");

    // Change burn wallet with wrong authority
    await expect(
      async () => await adminCoordinatorProgram.methods.updateBurnWallet(wallet.publicKey).rpc()
    ).rejects.toThrow("OnlyAdminAllowed");

    //////////////////////////
    // Change Config with right authority
    //////////////////////////
    const currentConfig = await getCoordinatorConfig(adminCoordinatorProgram);

    await tempAdminProgram.methods.proposeCoordinatorAuthority(AUTHORITY_KEYPAIR.publicKey).rpc();
    await adminCoordinatorProgram.methods.acceptCoordinatorAuthority().rpc();

    // Burn Wallet Change
    const newBurnWallet = PublicKey.unique();
    await adminCoordinatorProgram.methods.updateBurnWallet(newBurnWallet).rpc();

    // Foundation Wallet Change
    const newFoundationWallet = PublicKey.unique();
    await adminCoordinatorProgram.methods.updateFoundationWallet(newFoundationWallet).rpc();

    // Foundation Margin Percentage Change
    const newFoundationPercentage = 7;
    await adminCoordinatorProgram.methods
      .updateFoundationMarginPercentage(newFoundationPercentage)
      .rpc();

    await expect(
      async () => await adminCoordinatorProgram.methods.updateFoundationMarginPercentage(11).rpc()
    ).rejects.toThrow("InvalidFoundationMarginPercentage");

    // Burn Margin Percentage Change
    const newBurnPercentage = 3;
    await adminCoordinatorProgram.methods.updateBurnMarginPercentage(newBurnPercentage).rpc();

    await expect(
      async () => await adminCoordinatorProgram.methods.updateBurnMarginPercentage(11).rpc()
    ).rejects.toThrow("InvalidBurnMarginPercentage");

    const newConfig = await getCoordinatorConfig(adminCoordinatorProgram);
    expect(newConfig.coordinatorAdminAuthority).toEqual(wallet.publicKey);
    expect(newConfig.burnMarginPercentage).toEqual(newBurnPercentage);
    expect(newConfig.foundationMarginPercentage).toEqual(newFoundationPercentage);
    expect(newConfig.foundationWallet.toBase58()).toEqual(newFoundationWallet.toBase58());
    expect(newConfig.burnWallet.toBase58()).toEqual(newBurnWallet.toBase58());

    await adminCoordinatorProgram.methods.updateBurnWallet(burnWallet).rpc();
    await adminCoordinatorProgram.methods.updateFoundationWallet(foundationWallet).rpc();
    await adminCoordinatorProgram.methods.updateFoundationMarginPercentage(10).rpc();
    await adminCoordinatorProgram.methods.updateBurnMarginPercentage(10).rpc();
    //expect(config.slashCustody.toBase58()).toEqual(wallet.publicKey.toBase58());
    //expect(config.rewardProgramAuthority.toBase58()).toEqual(
    //  wallet.publicKey.toBase58()
    //);
  }, 30000);

  it("Create Coordinator", async () => {
    const currentCoordinators = (await getActiveCoordinator(coordinatorProgram)).length;
    //expect(currentCoordinators).toEqual(0);
    const coordinatorOwnerKey = coordinatorProgram.provider.wallet.publicKey;

    log.info("calling registerCoordinator for wallet: ", coordinatorOwnerKey.toBase58());
    const tx = await registerCoordinator(coordinatorProgram, "test");

    log.info("registered coordinator tx", tx);

    const testCoordinator = await getCoordinator(coordinatorProgram, coordinatorOwnerKey);

    expect(testCoordinator.state).toEqual({ pending: {} });
    expect(testCoordinator.name).toEqual("test");
    expect(testCoordinator.owner).toEqual(coordinatorOwnerKey);
    expect(testCoordinator.bump).not.toBeNull();
    log.info("Coordinator info: ", testCoordinator);

    /////////////////////////
    // Test approveCoordinator
    //////////////////////////
    const coordinatorAccountAddress = getCoordinatorAddress(
      coordinatorProgram,
      coordinatorOwnerKey
    );

    log.info("approving coordinator with authority: ", coordinatorOwnerKey.toBase58());
    log.info("coordinator address: ", coordinatorAddress);
    const approveTx = await approveCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);
    log.info("approved coordinator tx", approveTx);

    const approvedCoordinator = await getCoordinator(coordinatorProgram, coordinatorOwnerKey);

    expect(approvedCoordinator.state).toEqual({ approved: {} });
    const activeCoordinators = await getActiveCoordinator(coordinatorProgram);
    expect(activeCoordinators).toHaveLength(currentCoordinators + 1);

    const rejectTx = await rejectCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);
    const rejectedCoordinator = await getCoordinator(coordinatorProgram, coordinatorOwnerKey);

    expect(rejectedCoordinator.state).toEqual({ rejected: {} });
    const rejectedCoordinators = await getActiveCoordinator(coordinatorProgram);
    expect(rejectedCoordinators).toHaveLength(currentCoordinators);

    await expect(
      async () =>
        await crunchService.createCrunch({
          name: "test",
          payoutAmount: usdcInLowestDenomination(100),
          maxModelsPerCruncher: 2,
        })
    ).rejects.toThrow("OnlyApprovedCoordinatorsAllowed");

    await approveCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);

    const crunchName = "test coordinator rejection";
    const txCreateCrunch = await crunchService.createCrunch({
      name: crunchName,
      payoutAmount: 100,
      maxModelsPerCruncher: 2,
    });

    log.info("created crunch tx", txCreateCrunch);

    await rejectCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);

    const crunchAddress = await crunchService.getAccountService().getCrunchAddress(crunchName);

    //native transfer instruction, rejected coordinator can do that
    await crunchService.depositRewardUsdc(crunchAddress, 100);
    await expect(async () => await crunchService.startCrunch(crunchName)).rejects.toThrow(
      "OnlyApprovedCoordinatorsAllowed"
    );

    await approveCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);
    await crunchService.startCrunch(crunchName);
    await await rejectCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);
    setLevel("silent");

    const prizes = await getPrizes({ length: 1 });
    await cruncherServiceWithUserWallet.registerCruncher(crunchAddress, "test user cruncher");
    await cruncherServiceWithUserWallet.addModel(crunchAddress, "id_1", "fakesignature", {
      submissionId: "test user cruncher",
      resourceId: "test user cruncher",
      hardwareType: "GPU",
      desiredState: "START",
    });
    await expect(
      async () => await crunchService.checkpointInitialize(crunchName, prizes)
    ).rejects.toThrow("OnlyApprovedCoordinatorsAllowed");
    setLevel("silent");
    await approveCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);
    await crunchService.checkpointInitialize(crunchName, prizes);
    await rejectCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);

    await expect(async () => await crunchService.endCrunch(crunchName)).rejects.toThrow(
      "OnlyApprovedCoordinatorsAllowed"
    );

    await approveCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);

    //end crunch needs to have the margin wallets setup

    const program = crunchService.getProgram();
    const config = await crunchService.getAccountService().getCoordinatorConfig();
    await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      AUTHORITY_KEYPAIR,
      config.usdcMint,
      config.foundationWallet,
      false,
      undefined,
      undefined
    );

    await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      AUTHORITY_KEYPAIR,
      config.usdcMint,
      config.burnWallet,
      false,
      undefined,
      undefined
    );

    await crunchService.endCrunch(crunchName);

    await rejectCoordinator(adminCoordinatorProgram, coordinatorOwnerKey);
    await expect(async () => await crunchService.drainUsdcFromCrunch(crunchName)).rejects.toThrow(
      "OnlyApprovedCoordinatorsAllowed"
    );
  }, 10000);
});
