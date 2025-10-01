import { log } from "@crunchdao/crunch-client";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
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
import { BN } from "@coral-xyz/anchor";

// TODO
const AUTHORITY_KEYPAIR = Keypair.generate();
const STAKING_ADDRESS = Keypair.generate().publicKey;
const MAX_VOTER_WEIGHT = BigInt("18446744073709551615");
const REALM_ID = new PublicKey("CrunchRealm");
const GOVERNANCE_ADDRESS = () => new PublicKey("CrunchGovernance");

export class SetupGovernanceCommand extends BaseCommand {
  async execute(): Promise<void> {
    this.displayAction("Setting up governance");
    try {
      const realmsTx = new Transaction();
      await withCreateRealm(
        realmsTx.instructions,
        this.networkConstants.GOVERNANCE_ADDRESS!, // Address of the governance program
        PROGRAM_VERSION, // Version of the on-chain governance program
        "Crunch Governance", // `name` of the realm
        this.provider.wallet.publicKey, // Address of the realm authority
        this.networkConstants.CRNCH_TOKEN, // Address of the CRNCH token
        AUTHORITY_KEYPAIR.publicKey, // Address of the payer
        undefined, // No council mint
        MintMaxVoteWeightSource.FULL_SUPPLY_FRACTION, // Irrelevant because we use the max voter weight plugin
        // eslint-disable-next-line
        new BN(18446744073709551615),
        {
          voterWeightAddin: STAKING_ADDRESS, // Voter weight plugin
          maxVoterWeightAddin: STAKING_ADDRESS, // Max voter weight plugin
          tokenType: GoverningTokenType.Dormant, // Users should never deposit tokens but instead use the staking program
        },
        undefined // No council mint
      );

      await this.provider.sendAndConfirm(realmsTx, [this.provider.wallet.publicKey]);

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
      await this.provider.sendAndConfirm(governanceTx, [AUTHORITY_KEYPAIR]);
      this.displayActionComplete("Setting up margin atas");
    } catch (error) {
      log.error("Error setting up margin atas:", error);
    }
  }
}
