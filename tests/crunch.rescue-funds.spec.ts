import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import {
  approveCoordinator,
  CrunchAccountService,
  CrunchAccountServiceWithContext,
  CrunchDirectExecutionWrapper,
  log,
  registerCoordinator,
  requestAirdrop,
  setLevel,
} from "@crunchdao/sdk";
import { loadKeypair } from "@crunchdao/shared-cli";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createTransferCheckedInstruction,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import {
  getAccount,
  getAssociatedTokenAddressSync,
  getOrCreateAssociatedTokenAccount,
} from "@solana/spl-token/";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  initializeSeasons,
  initializeTestAccounts,
  preparePoolForCoordinator,
} from "./spec.accounts.initialize";
import { setupCoordinatorPoolProgram, setupProgram } from "./spec.utils";

export const USER_WITHTOKENACCOUNTS_KEYPAIR = loadKeypair(
  "./accounts/user-without_atas-keypair.json"
);

setLevel("silent");

const USER_HACKER_UNREGISTERED_KEYPAIR = loadKeypair("./accounts/user-unregistered.json");
const COORDINATOR_HACKER_KEYPAIR = loadKeypair("./accounts/coordinator-hacker.json");
const USER_KEYPAIR = loadKeypair("./accounts/user.json");
const COORDINATOR_KEYPAIR_FOR_CRUNCH = loadKeypair("./accounts/staking_coordinator.json");
const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
const FOUNDATION_KEYPAIR = loadKeypair("./accounts/foundation_wallet.json");

describe("Crunch Rescue funds", () => {
  const crunchName = "help-me-rescue";

  let crunchAddress: PublicKey;
  let crunchServiceWithCoordinatorWallet: CrunchDirectExecutionWrapper;
  let crunchServiceWithAuthorityWallet: CrunchDirectExecutionWrapper;

  let crunchAccountService: CrunchAccountService;

  let stakingProgram: Program<Staking>;
  let coordinatorPoolProgram: Program<CoordinatorPool>; // For season operations

  beforeAll(async () => {
    // ***** SETUP COORDINATOR WALLET AND PROGRAM *****
    const coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR_FOR_CRUNCH);
    crunchAccountService = CrunchAccountServiceWithContext({
      program: coordinatorProgram,
    });

    log.info("coordinator program", coordinatorProgram.programId.toBase58());

    crunchServiceWithCoordinatorWallet = CrunchDirectExecutionWrapper.createForKeypair(
      COORDINATOR_KEYPAIR_FOR_CRUNCH
    );

    // ***** SETUP AUTHORITY WALLET AND PROGRAM *****

    crunchServiceWithAuthorityWallet =
      CrunchDirectExecutionWrapper.createForKeypair(AUTHORITY_KEYPAIR);

    const authorityWallet = (
      crunchServiceWithAuthorityWallet.getProgram().provider as AnchorProvider
    ).wallet;

    //let currentSignRemotePayer = createRemoteSigner("http://localhost:3000");
    // ***** SETUP CONNECTION *****

    const connection = crunchServiceWithCoordinatorWallet.getProgram().provider.connection;

    await requestAirdrop(connection, AUTHORITY_KEYPAIR.publicKey, 100);

    //needs a lot of sold to fund the coordinator pool account
    await requestAirdrop(connection, COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey, 100);

    //only this user needs to have some sol, otherwise cannot create a TokenAccount
    await requestAirdrop(connection, USER_HACKER_UNREGISTERED_KEYPAIR.publicKey, 1);

    await requestAirdrop(connection, COORDINATOR_HACKER_KEYPAIR.publicKey, 1);

    log.info(
      "KEYPAIRS:: authority, coordinator, cruncher",
      authorityWallet.publicKey.toBase58(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey.toBase58(),
      USER_KEYPAIR.publicKey.toBase58()
    );
    crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    //setup the ATAs for foundation and burn wallets
    const program = crunchServiceWithCoordinatorWallet.getProgram();
    const config = await crunchAccountService.getCoordinatorConfig();
    await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      AUTHORITY_KEYPAIR,
      config.usdcMint,
      config.foundationWallet,
      false,
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      AUTHORITY_KEYPAIR,
      config.usdcMint,
      config.burnWallet,
      false,
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    const provider = program.provider as AnchorProvider;
    stakingProgram = new Program<Staking>(StakingIDL, provider);

    coordinatorPoolProgram = await setupCoordinatorPoolProgram(COORDINATOR_KEYPAIR_FOR_CRUNCH);

    await initializeTestAccounts({
      stakingProgram,
      poolProgram: coordinatorPoolProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: false,
    });

    const stakingAdminPoolProgram = await setupCoordinatorPoolProgram(FOUNDATION_KEYPAIR);
    await initializeSeasons(stakingAdminPoolProgram);

    await registerCoordinator(program, "coordinator for rescue spec");
    await approveCoordinator(
      crunchServiceWithAuthorityWallet.getProgram(),
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    await preparePoolForCoordinator(COORDINATOR_KEYPAIR_FOR_CRUNCH);
  });

  const CRUNCH_AUTHORITY_SEED = "crunch_deposit_authority";
  let rewardVaultAuthority: PublicKey;

  it("Setup everything", async () => {
    const program = crunchServiceWithCoordinatorWallet.getProgram();
    const connection = program.provider.connection;
    const config = await crunchAccountService.getCoordinatorConfig();

    const coordinatorAddress = crunchAccountService.getCoordinatorAddress(
      COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey
    );
    const coordinatorAccount = await program.account.coordinator.fetchNullable(coordinatorAddress);
    log.info("coordinator account", coordinatorAccount);
    expect(coordinatorAccount).not.toBeNull();

    const payoutAmount = 100;
    await crunchServiceWithCoordinatorWallet.createCrunch({
      name: crunchName,
      payoutAmount,
      maxModelsPerCruncher: 1,
    });

    [rewardVaultAuthority] = PublicKey.findProgramAddressSync(
      [Buffer.from(CRUNCH_AUTHORITY_SEED), crunchAddress.toBuffer()],
      program.programId
    );

    console.log("crunchAddress:", crunchAddress.toBase58());
    console.log("rewardVaultAuthority:", rewardVaultAuthority.toBase58());

    const strayAta = getAssociatedTokenAddressSync(
      config.usdcMint,
      rewardVaultAuthority,
      true
    );
    console.log("expected strayAta:", strayAta.toBase58());

    await getOrCreateAssociatedTokenAccount(
      connection,
      AUTHORITY_KEYPAIR, // payer
      config.usdcMint,
      rewardVaultAuthority, // owner = crunch PDA (like Squads did)
      true, // allowOwnerOffCurve
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID
    );
  });

  it("fails to rescue funds with the wrong coordinator", async () => {
    const crunchServiceWithHackerWallet = CrunchDirectExecutionWrapper.createForKeypair(
      COORDINATOR_HACKER_KEYPAIR
    );

    await registerCoordinator(
      crunchServiceWithHackerWallet.getProgram(),
      "hacker coordinator for rescue"
    );
    await approveCoordinator(
      crunchServiceWithAuthorityWallet.getProgram(),
      COORDINATOR_HACKER_KEYPAIR.publicKey
    );

    await expect(async () => {
      await crunchServiceWithHackerWallet.rescueFunds(crunchName, true);
    }).rejects.toThrow("OnlyCoordinatorCanRescueFunds");
  });

  it("rescues USDC from a stray ATA created by Squads into the real reward vault", async () => {
    const program = crunchServiceWithCoordinatorWallet.getProgram();
    const connection = program.provider.connection;
    const config = await crunchAccountService.getCoordinatorConfig();

    // Get the crunch and its intended reward vault (the custom PDA vault)
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const realVault = await getAccount(connection, crunch.rewardVault);
    const realVaultBalanceBefore = Number(realVault.amount);

    // Simulate what Squads did: derive and create the ATA of the crunch PDA itself,
    // then send USDC to it instead of to the real reward vault
    const strayAtaAddress = getAssociatedTokenAddressSync(
      config.usdcMint,
      rewardVaultAuthority, // the crunch PDA is the "wallet" here
      true // allowOwnerOffCurve = true since it's a PDA
    );

    const STRAY_AMOUNT = 42_000_000; // 42 USDC

    async function depositToTokenAccount(tokenAccount: PublicKey, amount: number) {
      const coordinatorUsdcAta = getAssociatedTokenAddressSync(
        config.usdcMint,
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey,
        false
      );

      const transferIx = createTransferCheckedInstruction(
        coordinatorUsdcAta, // source
        config.usdcMint, // mint
        tokenAccount, // destination (the stray ATA)
        COORDINATOR_KEYPAIR_FOR_CRUNCH.publicKey, // authority
        amount,
        6 // USDC decimals
      );

      const tx = new Transaction().add(transferIx);
      await (program.provider as AnchorProvider).sendAndConfirm(tx, [
        COORDINATOR_KEYPAIR_FOR_CRUNCH,
      ]);
    }

    // Fund the stray ATA (mimicking the erroneous Squads transfer)
    await depositToTokenAccount(strayAtaAddress, STRAY_AMOUNT);

    const strayAtaBefore = await getAccount(connection, strayAtaAddress);
    expect(Number(strayAtaBefore.amount)).toBe(STRAY_AMOUNT);

    console.log("crunch key:", crunchAddress.toBase58());
    console.log("reward_vault:", crunch.rewardVault.toBase58());

    console.log("reward_vault_authority:", rewardVaultAuthority.toBase58());

    // Now call the rescue instruction
    await crunchServiceWithCoordinatorWallet.rescueFunds(crunchName, true);

    // Stray ATA should be empty (and closed)
    await expect(getAccount(connection, strayAtaAddress)).rejects.toThrow();

    // Real vault should have received the funds
    const realVaultAfter = await getAccount(connection, crunch.rewardVault);
    expect(Number(realVaultAfter.amount)).toBe(realVaultBalanceBefore + STRAY_AMOUNT);
  });
});
