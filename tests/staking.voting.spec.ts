import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, IdlAccounts, Program, Wallet } from "@coral-xyz/anchor";
import { Connection, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import {
  log,
  StakingServiceWithContext,
  StakingService,
  updateStakingConfig,
  getStakingConfig,
  createStreamflowMetadata,
  requestAirdrop,
  waitForConfirmation,
  createStakingGovernancePool,
  addCoordinatorToPoolData,
  markStakingAccountAsCoordinator,
  getCoordinatorPoolConfig,
  getCoordinatorPoolDataProxy,
  advanceEpoch,
  createStakingConfig,
  StakingClient,
} from "@crunchdao/sdk";
import { getStakingAccountAddress } from "@crunchdao/sdk/pdas";

import { CoordinatorPool, Staking, StakingIDL } from "@crunchdao/programs";
type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
import { getMint } from "@solana/spl-token";

import { setupCoordinatorPoolProgram } from "./spec.utils";
import {
  AUTHORITY_KEYPAIR,
  USER_KEYPAIR,
  COORDINATOR_KEYPAIR,
  REWARD_AUTHORITY_KEYPAIR,
  CRNCH_TOKEN,
  CRUNCH_GOVERNANCE_REALM,
  COORDINATOR_POOL_CONFIG_PDA,
  initializeTestAccounts,
} from "./spec.accounts.initialize";

import { convertBNToBigInt } from "@crunchdao/sdk/utils/bn";
import { setLevel } from "loglevel";
setLevel("warn");

const INITIAL_DEPOSIT_AMOUNT = 10; // 10 CRNCH
const VOTE_AMOUNT = 2; // 5 CRNCH

const convert_to_smallest_crunch_unit = async (connection: Connection, amount: number) => {
  const mint = await getMint(connection, CRNCH_TOKEN);
  return BigInt(Math.floor(amount * Math.pow(10, mint.decimals)));
};

const assertVoterWeightToBe = async (stakingProgram: Program<Staking>, value: number) => {
  const voterWeightRecords = await stakingProgram.account.voterWeightRecord.all();
  const voterWeightRecord = voterWeightRecords[0].account;
  expect(Number(voterWeightRecord.voterWeight)).toBe(value);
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

    const positionsAfter = await stakingClient.getStakingPositionsAccount();
    const votingPositions = positionsAfter.getVotingPositions();
    expect(votingPositions.length).toBe(1);
    expect(votingPositions[0].amount).toBe(voteAmount * 2n);
  });

  /*it("should unstake some amount from voting", async () => {
    const voteAmount = await convert_to_smallest_crunch_unit(connection, VOTE_AMOUNT);

    await stakingClient.unstakeFromGovernance(voteAmount, {
      createVoterRecordIfMissing: false,
    });

    await stakingClient.stakeToGovernance(voteAmount, {
      createVoterRecordIfMissing: false,
    });

    const positionsAfter = convertBNToBigInt(await stakingClient.getStakingPositionsAccount()).data;
    const votingPositions = positionsAfter.positions.filter(
      (position) => position.targetWithParameters.voting !== undefined
    );
    expect(votingPositions.length).toBe(1);
    expect(votingPositions[0].amount).toBe(voteAmount * 2n);
  });*/
});
