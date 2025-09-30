import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, IdlAccounts, Program, Wallet } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddressSync, getAccount } from '@solana/spl-token';
 
import { Staking } from "../target/types/staking";
import { loadKeypair } from "../app/utils/keys";

import log from "../lib/utils/logging";
log.setLevel("debug");

import {
  StakingService,
  StakingServiceWithContext,
  createStakingConfig,
} from "../lib/services/staking.service";
import { getNetworkConstants } from "../lib/config/network-constants";

type StakingConfig = IdlAccounts<Staking>["stakingConfig"];
// eslint-disable-next-line @typescript-eslint/no-require-imports
const IDL = require("../target/idl/staking.json");

const { CRNCH_TOKEN } = getNetworkConstants("localnet");
const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");
//use this keypair because it has some CRNCH tokens
const USER_KEYPAIR = loadKeypair("./accounts/user.json");
const STREAMFLOW_CONTRACT_ADDRESS = new PublicKey("8JMehcrSMbC7HSXVbVUX6siBTFhwMZHp2MtMCdHcoNbJ");
const CRUNCH_GOVERNANCE_REALM = new PublicKey("8ZsD6w5r7mHkR3w2d8bF7yV4v1vU6d8Z1z5X9yV3J7oK");


describe("Staking admin", () => {
  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    stakingProgram = new Program<Staking>(IDL, provider);
  });

  it("creates a staking config", async () => {
    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
      stakingAdminAuthority: AUTHORITY_KEYPAIR.publicKey,
      crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM
    };

    const tx = await createStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
    log.info("created staking config", tx);
});

describe("User Voter weight Staking ", () => {

  let stakingProgram: Program<Staking>;
  let stakingService: StakingService;
  let provider: AnchorProvider;
  

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    const wallet = new Wallet(USER_KEYPAIR);
    const customProvider = new AnchorProvider(provider.connection, wallet, provider.opts);
    anchor.setProvider(customProvider);
    stakingProgram = anchor.workspace.Staking as Program<Staking>;
    stakingService = StakingServiceWithContext({
      program: stakingProgram,
      CRNCH_TOKEN,
    });

    await provider.connection.requestAirdrop(USER_KEYPAIR.publicKey, 10 * LAMPORTS_PER_SOL);

    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 1);
  });

  it("creates a staking config", async () => {
    const config: StakingConfig = {
      bump: 255,
      crnchMint: CRNCH_TOKEN,
      stakingAdminAuthority: AUTHORITY_KEYPAIR.publicKey,
      crnchGovernanceRealm: CRUNCH_GOVERNANCE_REALM,
    };
    log.info("creating staking config", config);

    const tx = await createStakingConfig(stakingProgram, AUTHORITY_KEYPAIR, config);
    log.info("created staking config", tx);
  });
  
  xit("should first stake some tokens, so that we get a stake account", async () => {

    const walletPublicKey = provider.wallet.publicKey;

    const depositAmount = 1000; // 1000 CRNCH
    const tx = await stakingService.stakeAmount(depositAmount);
    console.log("Stake transaction", tx);
  });

  xit("should create a new streamflow metadata account", async () => {

    await stakingService.createStreamflowMetadata( new PublicKey(STREAMFLOW_CONTRACT_ADDRESS) );

    const accounts = await stakingProgram.account.streamflowVestingContractMetadata.all();
    const streamflowMetadataAccounts = accounts.filter((account) => {
      return account.account.wallet.toBase58() === provider.wallet.publicKey.toBase58() &&
             account.account.streamflowMetadata.toBase58() === STREAMFLOW_CONTRACT_ADDRESS.toBase58();
    });
    expect(streamflowMetadataAccounts.length).toBe(1);
  });

  xit("should create a new Voter weight record", async () => {

    await stakingService.createVoterRecord();

    const voterWeightRecords = await stakingProgram.account.voterWeightRecord.all();
    expect(voterWeightRecords.length).toBe(1);
  });
});