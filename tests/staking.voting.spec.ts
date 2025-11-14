import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Program, Wallet } from "@coral-xyz/anchor";
import { Connection, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { requestAirdrop, waitForConfirmation, StakingClient } from "@crunchdao/sdk";

import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
import { getMint } from "@solana/spl-token";

import { setupCoordinatorPoolProgram } from "./spec.utils";
import {
  USER_KEYPAIR,
  REWARD_AUTHORITY_KEYPAIR,
  CRNCH_TOKEN,
  initializeTestAccounts,
} from "./spec.accounts.initialize";

import { setLevel } from "loglevel";
setLevel("warn");

const INITIAL_DEPOSIT_AMOUNT = 10; // 10 CRNCH
const VOTE_AMOUNT = 5; // 5 CRNCH

const convert_to_smallest_crunch_unit = async (connection: Connection, amount: number) => {
  const mint = await getMint(connection, CRNCH_TOKEN);
  return BigInt(Math.floor(amount * Math.pow(10, mint.decimals)));
};

describe("Staking admin", () => {
  let stakingProgram: Program<Staking>;
  let provider: AnchorProvider;
  let rewardAuthorityProgram: Program<CoordinatorPool>; // For season operations

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(StakingIDL, provider);
    rewardAuthorityProgram = await setupCoordinatorPoolProgram(REWARD_AUTHORITY_KEYPAIR);

    await requestAirdrop(provider.connection, REWARD_AUTHORITY_KEYPAIR.publicKey, 19);
  });

  it("creates a staking config", async () => {
    // Use shared initialization function
    await initializeTestAccounts({
      stakingProgram,
      poolProgram: rewardAuthorityProgram,
      provider,
      initializeStaking: true,
      initializePool: false,
      initializeSeasons: false,
    });
  });
});

describe("Staking User", () => {
  let stakingClient: StakingClient;
  let connection: Connection;
  beforeAll(async () => {
    let provider: AnchorProvider;
    let customProvider: AnchorProvider;

    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(USER_KEYPAIR);
    customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    connection = customProvider.connection;
    stakingClient = new StakingClient({
      connection: customProvider.connection,
      wallet,
    });
    const tx = await provider.connection.requestAirdrop(
      USER_KEYPAIR.publicKey,
      10 * LAMPORTS_PER_SOL
    );
    await waitForConfirmation(tx, provider.connection);
  });

  it("Sets up a user for staking", async () => {
    const depositAmountInSmallestUnit = await convert_to_smallest_crunch_unit(
      connection,
      INITIAL_DEPOSIT_AMOUNT
    );

    const tx = await stakingClient.depositAmount(depositAmountInSmallestUnit);
    await waitForConfirmation(tx, connection);
  });

  it("should create 2 voter positions, that merge to one", async () => {
    const voteAmount = await convert_to_smallest_crunch_unit(connection, VOTE_AMOUNT);

    await stakingClient.stakeToGovernance(voteAmount, {
      createVoterRecordIfMissing: false,
    });

    await stakingClient.stakeToGovernance(voteAmount, {
      createVoterRecordIfMissing: false,
    });

    const positionsAfter = await stakingClient.getStakingPositions();
    expect(positionsAfter).not.toBeNull();
    const votingPositions = positionsAfter.getVotingPositions();
    expect(votingPositions.length).toBe(1);
    expect(votingPositions[0].amount).toBe(voteAmount * 2n);
  });

  it("should unstake some amount from voting", async () => {
    const voteAmount = await convert_to_smallest_crunch_unit(connection, VOTE_AMOUNT);
    await stakingClient.unstakeFromGovernance(voteAmount);

    const positionsAfter = await stakingClient.getStakingPositions();
    const votingPositions = positionsAfter.getVotingPositions();
    expect(votingPositions.length).toBe(1);
    expect(votingPositions[0].amount).toBe(voteAmount);

    const voteAmount2 = await convert_to_smallest_crunch_unit(connection, 100 * VOTE_AMOUNT);
    await stakingClient.unstakeFromGovernance(voteAmount2);

    const positionsAfter2 = await stakingClient.getStakingPositions();
    const votingPositions2 = positionsAfter2.getVotingPositions();
    expect(votingPositions2.length).toBe(0);
  });
});
