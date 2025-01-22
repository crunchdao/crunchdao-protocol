import {
  GovernanceConfig,
  VoteTipping,
  VoteThreshold,
  VoteThresholdType,
  withCreateProgramGovernance,
  GoverningTokenType,
  MintMaxVoteWeightSource,
  PROGRAM_VERSION,
  withCreateRealm,
} from "@solana/spl-governance";
import { Transaction, Connection, PublicKey } from "@solana/web3.js";
import { AUTHORITY_KEYPAIR, CRNCH_TOKEN, RPC_NODE } from "../constants_devnet";
import { STAKING_ADDRESS, GOVERNANCE_ADDRESS } from "../constants";
import BN from "bn.js";
import { REALM_ID } from "../constants";

/////////////////////////////////////////
// This sets up the realm and governance
async function main() {
  const client = new Connection(RPC_NODE);

  ////////////////////////////////////
  // Setup Realm
  ////////////////////////////////////
  const realmsTx = new Transaction();
  await withCreateRealm(
    realmsTx.instructions,
    GOVERNANCE_ADDRESS(), // Address of the governance program
    PROGRAM_VERSION, // Version of the on-chain governance program
    "CruncDAO Governance", // `name` of the realm
    AUTHORITY_KEYPAIR.publicKey, // Address of the realm authority
    CRNCH_TOKEN, // Address of the CRNCH token
    AUTHORITY_KEYPAIR.publicKey, // Address of the payer
    undefined, // No council mint
    MintMaxVoteWeightSource.FULL_SUPPLY_FRACTION, // Irrelevant because we use the max voter weight plugin
    new BN(18446744073709551615),
    {
      voterWeightAddin: STAKING_ADDRESS, // Voter weight plugin
      maxVoterWeightAddin: STAKING_ADDRESS, // Max voter weight plugin
      tokenType: GoverningTokenType.Dormant, // Users should never deposit tokens but instead use the staking program
    },
    undefined // No council mint
  );

  await provider.sendAndConfirm(realmsTx, [AUTHORITY_KEYPAIR]);

  ////////////////////////////////////
  // Setup Governance
  ////////////////////////////////////
  const governanceTx = new Transaction();

  let governanceConfig = new GovernanceConfig({
    communityVoteThreshold: new VoteThreshold({
      type: VoteThresholdType.YesVotePercentage,
      value: 10, // 10%
    }),
    minCommunityTokensToCreateProposal: new BN(MAX_VOTER_WEIGHT.toString()),
    minInstructionHoldUpTime: 0, // 0 seconds
    baseVotingTime: 7, // Is equal to 1 week epochs
    communityVoteTipping: VoteTipping.Strict,
    minCouncilTokensToCreateProposal: new BN(1), // Not used since we don't have a council

    // V3
    councilVoteThreshold: new VoteThreshold({
      type: VoteThresholdType.Disabled,
    }),
    councilVetoVoteThreshold: new VoteThreshold({
      type: VoteThresholdType.Disabled,
    }),
    communityVetoVoteThreshold: new VoteThreshold({
      type: VoteThresholdType.Disabled,
    }),
    councilVoteTipping: VoteTipping.Strict, // Not used since we don't have a council
    votingCoolOffTime: 0,
    depositExemptProposalCount: 100,
  });

  await withCreateProgramGovernance(
    governanceTx.instructions,
    GOVERNANCE_ADDRESS(), // Address of our instance of the governance program
    PROGRAM_VERSION, // Version of the on-chain program
    REALM_ID, // Address of the CrunchDAO realm
    STAKING_ADDRESS, // Address of the staking program
    governanceConfig, // Governance config
    false, // Transfer upgrade authority
    AUTHORITY_KEYPAIR.publicKey, // Program authority
    new PublicKey(0), // The realm authority is creating it, so this doesn't need to be defined
    AUTHORITY_KEYPAIR.publicKey, // Payer address
    AUTHORITY_KEYPAIR.publicKey // Realm authority
  );
  await provider.sendAndConfirm(governanceTx, [AUTHORITY_KEYPAIR]);
}
main();
