import * as anchor from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { loadKeypair } from "@crunchdao/shared-cli";
import { requestAirdrop } from "@crunchdao/sdk";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { getNetworkConstants, log } from "@crunchdao/sdk";
import {
  approveCoordinator,
  registerCoordinator,
  getCoordinator,
  getCoordinatorConfig,
  CruncherServiceWithContext,
} from "@crunchdao/sdk";
import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram, setupProgram, signRemotePayer } from "./spec.utils";
import { initializeTestAccounts } from "./spec.accounts.initialize";

const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const TEMP_ADMIN_AUTHORITY_KEYPAIR = loadKeypair("./accounts/user.json");
const COORDINATOR_KEYPAIR = loadKeypair("./accounts/coordinator.json");
const USER_KEYPAIR = loadKeypair("./accounts/user.json");
const { USDC_TOKEN } = getNetworkConstants("localnet");

describe("coordinator", () => {
  let coordinatorProgram;
  let adminCoordinatorProgram;
  let tempAdminProgram;
  let wallet;

  let stakingProgram: Program<Staking>;
  let coordinatorPoolProgram: Program<CoordinatorPool>;

  beforeAll(async () => {
    // 4xnqER ...
    adminCoordinatorProgram = await setupProgram(AUTHORITY_KEYPAIR);
    // AKo4w2 ...
    tempAdminProgram = await setupProgram(TEMP_ADMIN_AUTHORITY_KEYPAIR);
    // 2VfSp ....
    coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR);

    let currentSignRemotePayer = signRemotePayer;
    const programWithUserKeypair = await setupProgram(USER_KEYPAIR);

    CruncherServiceWithContext({
      program: programWithUserKeypair,
      CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
      remoteSigner: currentSignRemotePayer,
      getPriorityFee: async () => {
        return 0;
      },
    });

    wallet = (adminCoordinatorProgram.provider as anchor.AnchorProvider).wallet;
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      AUTHORITY_KEYPAIR.publicKey,
      100
    );
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      TEMP_ADMIN_AUTHORITY_KEYPAIR.publicKey,
      100
    );
    await requestAirdrop(
      adminCoordinatorProgram.provider.connection,
      COORDINATOR_KEYPAIR.publicKey,
      100
    );
    const provider = adminCoordinatorProgram.provider as AnchorProvider;
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    coordinatorPoolProgram = await setupCoordinatorPoolProgram(TEMP_ADMIN_AUTHORITY_KEYPAIR);

    await initializeTestAccounts({
      stakingProgram,
      poolProgram: coordinatorPoolProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: false,
    });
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
    await getCoordinatorConfig(adminCoordinatorProgram);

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
    const coordinatorOwnerKey = coordinatorProgram.provider.wallet.publicKey;

    //register the authority account as a coordinator, to be able to slash the original coordinator and replace it with the authority account coordinator
    await registerCoordinator(adminCoordinatorProgram, "Authority Coordinator");
    await approveCoordinator(adminCoordinatorProgram, AUTHORITY_KEYPAIR.publicKey);

    log.info("calling registerCoordinator for wallet: ", coordinatorOwnerKey.toBase58());
    const tx = await registerCoordinator(coordinatorProgram, "test");

    log.info("registered coordinator tx", tx);

    const testCoordinator = await getCoordinator(coordinatorProgram, coordinatorOwnerKey);

    expect(testCoordinator.state).toEqual({ pending: {} });
    expect(testCoordinator.name).toEqual("test");
    expect(testCoordinator.owner).toEqual(coordinatorOwnerKey);
    expect(testCoordinator.bump).not.toBeNull();
    log.info("Coordinator info: ", testCoordinator);
  }, 30000);
});
