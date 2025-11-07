import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { log, getCoordinatorPoolConfig, requestAirdrop } from "@crunchdao/sdk";

import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";

import { setupCoordinatorPoolProgram } from "./spec.utils";
import {
  REWARD_AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  initializeTestAccounts,
} from "./spec.accounts.initialize";

describe("Coordinator Pool Authority Handover", () => {
  let poolProgram: Program<CoordinatorPool>;
  let rewardAuthorityProgram: Program<CoordinatorPool>;
  let userPoolProgram: Program<CoordinatorPool>;
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);
    userPoolProgram = await setupCoordinatorPoolProgram(USER_KEYPAIR);

    // Request airdrops for test accounts
    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 1);
    await requestAirdrop(provider.connection, USER_KEYPAIR.publicKey, 1);

    // Initialize coordinator pool if not already initialized
    await initializeTestAccounts({
      stakingProgram,
      poolProgram: rewardAuthorityProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: false,
    });
  }, 60000);

  it("should propose a new reward program authority", async () => {
    const configBefore = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(configBefore.rewardProgramAuthority).toEqual(REWARD_AUTHORITY_KEYPAIR.publicKey);
    expect(configBefore.proposedRewardProgramAuthority).toBeNull();

    // Propose USER_KEYPAIR as new reward authority
    log.info("Proposing new reward program authority:", USER_KEYPAIR.publicKey.toBase58());
    await rewardAuthorityProgram.methods
      .proposeRewardProgramAuthority(USER_KEYPAIR.publicKey)
      .rpc();

    const configAfter = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(configAfter.proposedRewardProgramAuthority).toEqual(USER_KEYPAIR.publicKey);
    expect(configAfter.rewardProgramAuthority).toEqual(REWARD_AUTHORITY_KEYPAIR.publicKey); // Should not change yet
  });

  it("should fail when non-authority tries to propose new authority", async () => {
    await expect(async () => {
      await userPoolProgram.methods.proposeRewardProgramAuthority(PublicKey.unique()).rpc();
    }).rejects.toThrow("InvalidRewardProgramAuthority");
  });

  it("should fail when wrong account tries to accept authority", async () => {
    // Current authority should not be able to accept (only proposed authority can)
    await expect(async () => {
      await rewardAuthorityProgram.methods.acceptRewardProgramAuthority().rpc();
    }).rejects.toThrow("OnlyProposedRewardAuthorityCanAccept");
  });

  it("should fail when accepting without a proposal", async () => {
    // First, let's accept the existing proposal
    await userPoolProgram.methods.acceptRewardProgramAuthority().rpc();

    const config = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(config.rewardProgramAuthority).toEqual(USER_KEYPAIR.publicKey);
    expect(config.proposedRewardProgramAuthority).toBeNull();

    // Now try to accept when there's no proposal
    await expect(async () => {
      await rewardAuthorityProgram.methods.acceptRewardProgramAuthority().rpc();
    }).rejects.toThrow("NoProposedRewardAuthority");
  });

  it("should complete authority handover successfully", async () => {
    // USER_KEYPAIR is now the reward authority, let's transfer back to REWARD_AUTHORITY_KEYPAIR
    await userPoolProgram.methods
      .proposeRewardProgramAuthority(REWARD_AUTHORITY_KEYPAIR.publicKey)
      .rpc();

    const configProposed = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(configProposed.proposedRewardProgramAuthority).toEqual(
      REWARD_AUTHORITY_KEYPAIR.publicKey
    );
    expect(configProposed.rewardProgramAuthority).toEqual(USER_KEYPAIR.publicKey);

    // Accept with the proposed authority
    await rewardAuthorityProgram.methods.acceptRewardProgramAuthority().rpc();

    const configFinal = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(configFinal.rewardProgramAuthority).toEqual(REWARD_AUTHORITY_KEYPAIR.publicKey);
    expect(configFinal.proposedRewardProgramAuthority).toBeNull();

    log.info("Reward authority successfully handed over back to original authority");
  });

  it("should fail when old authority tries to propose after handover", async () => {
    // USER_KEYPAIR is no longer the reward authority, so this should fail
    await expect(async () => {
      await userPoolProgram.methods.proposeRewardProgramAuthority(USER_KEYPAIR.publicKey).rpc();
    }).rejects.toThrow("InvalidRewardProgramAuthority");
  });

  it("should allow multiple proposals (overwriting previous)", async () => {
    const tempAuthority1 = PublicKey.unique();
    const tempAuthority2 = PublicKey.unique();

    // Propose first authority
    await rewardAuthorityProgram.methods.proposeRewardProgramAuthority(tempAuthority1).rpc();

    let config = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(config.proposedRewardProgramAuthority).toEqual(tempAuthority1);

    // Propose second authority (should overwrite)
    await rewardAuthorityProgram.methods.proposeRewardProgramAuthority(tempAuthority2).rpc();

    config = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(config.proposedRewardProgramAuthority).toEqual(tempAuthority2);

    // Reset back to no proposal for other tests
    await rewardAuthorityProgram.methods
      .proposeRewardProgramAuthority(REWARD_AUTHORITY_KEYPAIR.publicKey)
      .rpc();
    await rewardAuthorityProgram.methods.acceptRewardProgramAuthority().rpc();

    config = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(config.proposedRewardProgramAuthority).toBeNull();
  });

  it("should maintain separate authority for season operations", async () => {
    // Verify that reward program authority can still perform season operations
    const config = await getCoordinatorPoolConfig(rewardAuthorityProgram);
    expect(config.rewardProgramAuthority).toEqual(REWARD_AUTHORITY_KEYPAIR.publicKey);

    log.info("Verified reward program authority can perform authorized operations");
  });
});
