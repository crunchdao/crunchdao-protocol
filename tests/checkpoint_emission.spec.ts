import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { REWARD_AUTHORITY_KEYPAIR, initializeTestAccounts } from "./spec.accounts.initialize";
import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import { setupCoordinatorPoolProgram } from "./spec.utils";
import { requestAirdrop } from "@crunchdao/sdk";

describe("Staking admin", () => {
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let poolProgram: Program<CoordinatorPool>; // For season operations

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    poolProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);

    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 19);
  });

  it("creates a staking config", async () => {
    // Use shared initialization function
    await initializeTestAccounts({
      stakingProgram,
      poolProgram,
      provider,
      initializeStaking: true,
      initializePool: true,
      initializeSeasons: true,
    });
  });

  it("receives checkpoint emission", async () => {});
});
