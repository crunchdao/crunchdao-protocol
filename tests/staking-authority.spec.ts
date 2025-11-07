import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { log, getStakingConfig, requestAirdrop } from "@crunchdao/sdk";

import { Staking, StakingIDL } from "@crunchdao/programs";

import { setupStakingProgram } from "./spec.utils";
import {
  AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  initializeTestAccounts,
} from "./spec.accounts.initialize";

describe("Staking Authority Handover", () => {
  let stakingProgram: Program<Staking>;
  let adminStakingProgram: Program<Staking>;
  let userStakingProgram: Program<Staking>;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    adminStakingProgram = await setupStakingProgram(AUTHORITY_KEYPAIR);
    userStakingProgram = await setupStakingProgram(USER_KEYPAIR);

    // Request airdrops for test accounts
    await requestAirdrop(provider.connection, AUTHORITY_KEYPAIR.publicKey, 1);
    await requestAirdrop(provider.connection, USER_KEYPAIR.publicKey, 1);

    // Initialize staking config if not already initialized
    await initializeTestAccounts({
      stakingProgram,
      poolProgram: null,
      provider,
      initializeStaking: true,
      initializePool: false,
      initializeSeasons: false,
    });
  }, 60000);

  it("should propose a new staking admin authority", async () => {
    const configBefore = await getStakingConfig(adminStakingProgram);
    expect(configBefore.stakingAdminAuthority).toEqual(AUTHORITY_KEYPAIR.publicKey);
    expect(configBefore.proposedStakingAdminAuthority).toBeNull();

    // Propose USER_KEYPAIR as new admin
    log.info("Proposing new staking admin authority:", USER_KEYPAIR.publicKey.toBase58());
    await adminStakingProgram.methods
      .proposeStakingAdminAuthority(USER_KEYPAIR.publicKey)
      .rpc();

    const configAfter = await getStakingConfig(adminStakingProgram);
    expect(configAfter.proposedStakingAdminAuthority).toEqual(USER_KEYPAIR.publicKey);
    expect(configAfter.stakingAdminAuthority).toEqual(AUTHORITY_KEYPAIR.publicKey); // Should not change yet
  });

  it("should fail when non-admin tries to propose new authority", async () => {
    await expect(async () => {
      await userStakingProgram.methods
        .proposeStakingAdminAuthority(PublicKey.unique())
        .rpc();
    }).rejects.toThrow("OnlyAdminAllowed");
  });

  it("should fail when wrong account tries to accept authority", async () => {
    // Current admin should not be able to accept (only proposed admin can)
    await expect(async () => {
      await adminStakingProgram.methods.acceptStakingAdminAuthority().rpc();
    }).rejects.toThrow("OnlyProposedAdminCanAccept");
  });

  it("should fail when accepting without a proposal", async () => {
    // First, let's accept the existing proposal
    await userStakingProgram.methods.acceptStakingAdminAuthority().rpc();

    const config = await getStakingConfig(stakingProgram);
    expect(config.stakingAdminAuthority).toEqual(USER_KEYPAIR.publicKey);
    expect(config.proposedStakingAdminAuthority).toBeNull();

    // Now try to accept when there's no proposal
    await expect(async () => {
      await adminStakingProgram.methods.acceptStakingAdminAuthority().rpc();
    }).rejects.toThrow("NoProposedAdmin");
  });

  it("should complete authority handover successfully", async () => {
    // USER_KEYPAIR is now the admin, let's transfer back to AUTHORITY_KEYPAIR
    await userStakingProgram.methods
      .proposeStakingAdminAuthority(AUTHORITY_KEYPAIR.publicKey)
      .rpc();

    const configProposed = await getStakingConfig(stakingProgram);
    expect(configProposed.proposedStakingAdminAuthority).toEqual(AUTHORITY_KEYPAIR.publicKey);
    expect(configProposed.stakingAdminAuthority).toEqual(USER_KEYPAIR.publicKey);

    // Accept with the proposed authority
    await adminStakingProgram.methods.acceptStakingAdminAuthority().rpc();

    const configFinal = await getStakingConfig(stakingProgram);
    expect(configFinal.stakingAdminAuthority).toEqual(AUTHORITY_KEYPAIR.publicKey);
    expect(configFinal.proposedStakingAdminAuthority).toBeNull();

    log.info("Authority successfully handed over back to original admin");
  });

  it("should fail when old admin tries to propose after handover", async () => {
    // USER_KEYPAIR is no longer admin, so this should fail
    await expect(async () => {
      await userStakingProgram.methods
        .proposeStakingAdminAuthority(USER_KEYPAIR.publicKey)
        .rpc();
    }).rejects.toThrow("OnlyAdminAllowed");
  });

  it("should allow multiple proposals (overwriting previous)", async () => {
    const tempAuthority1 = PublicKey.unique();
    const tempAuthority2 = PublicKey.unique();

    // Propose first authority
    await adminStakingProgram.methods.proposeStakingAdminAuthority(tempAuthority1).rpc();

    let config = await getStakingConfig(stakingProgram);
    expect(config.proposedStakingAdminAuthority).toEqual(tempAuthority1);

    // Propose second authority (should overwrite)
    await adminStakingProgram.methods.proposeStakingAdminAuthority(tempAuthority2).rpc();

    config = await getStakingConfig(stakingProgram);
    expect(config.proposedStakingAdminAuthority).toEqual(tempAuthority2);

    // Reset back to no proposal for other tests
    await adminStakingProgram.methods
      .proposeStakingAdminAuthority(AUTHORITY_KEYPAIR.publicKey)
      .rpc();
    await adminStakingProgram.methods.acceptStakingAdminAuthority().rpc();

    config = await getStakingConfig(stakingProgram);
    expect(config.proposedStakingAdminAuthority).toBeNull();
  });
});
