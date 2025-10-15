import { Command } from "commander";
import {
  GovernanceConfig,
  VoteTipping,
  VoteThreshold,
  VoteThresholdType,
  withCreateGovernance,
  withCreateTokenOwnerRecord,
  PROGRAM_VERSION,
} from "@solana/spl-governance";
import { Transaction, PublicKey } from "@solana/web3.js";
import { BN } from "@coral-xyz/anchor";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

class CreateGovernanceCommand extends BaseCommand {
  async execute(options: {
    realm: string;
    governedProgram?: string;
    communityVoteThreshold: string;
    minCommunityTokensPercentage: string;
    minInstructionHoldUpTime: string;
    baseVotingTime: string;
    maxVoterWeight: string;
    transferUpgradeAuthority: boolean;
    votingCoolOffTime: string;
    depositExemptProposalCount: string;
  }): Promise<void> {
    try {
      this.displayAction("Creating program governance");

      // Ensure we have a governance address for this network
      if (!this.networkConstants.GOVERNANCE_ADDRESS) {
        throw new Error(`No governance program address configured for network: ${this.network}`);
      }

      const tx = new Transaction();

      const maxVoterWeight = new BN(options.maxVoterWeight);
      const minCommunityTokens = maxVoterWeight
        .mul(new BN(options.minCommunityTokensPercentage))
        .div(new BN(100));

      const governanceConfig = new GovernanceConfig({
        communityVoteThreshold: new VoteThreshold({
          type: VoteThresholdType.YesVotePercentage,
          value: parseInt(options.communityVoteThreshold),
        }),
        minInstructionHoldUpTime: parseInt(options.minInstructionHoldUpTime),
        baseVotingTime: parseInt(options.baseVotingTime),
        communityVoteTipping: VoteTipping.Strict,
        minCommunityTokensToCreateProposal: new BN(minCommunityTokens),
        minCouncilTokensToCreateProposal: new BN(1),

        // V3 properties
        councilVoteThreshold: new VoteThreshold({
          type: VoteThresholdType.Disabled,
        }),
        councilVetoVoteThreshold: new VoteThreshold({
          type: VoteThresholdType.Disabled,
        }),
        communityVetoVoteThreshold: new VoteThreshold({
          type: VoteThresholdType.Disabled,
        }),
        councilVoteTipping: VoteTipping.Strict,
        votingCoolOffTime: parseInt(options.votingCoolOffTime),
        depositExemptProposalCount: parseInt(options.depositExemptProposalCount),
      });

      // First create a Token Owner Record for the user
      const tokenOwnerRecord = await withCreateTokenOwnerRecord(
        tx.instructions,
        this.networkConstants.GOVERNANCE_ADDRESS, // programId
        PROGRAM_VERSION, // programVersion
        new PublicKey(options.realm), // realm
        this.provider.wallet.publicKey, // governingTokenOwner
        this.networkConstants.CRNCH_TOKEN, // governingTokenMint
        this.provider.wallet.publicKey  // payer
      );

      // Then create the governance using the Token Owner Record
      await withCreateGovernance(
        tx.instructions,
        this.networkConstants.GOVERNANCE_ADDRESS, // programId
        PROGRAM_VERSION, // programVersion
        new PublicKey(options.realm), // realm
        options.governedProgram ? new PublicKey(options.governedProgram) : undefined, // governedAccount (optional)
        governanceConfig, // config
        tokenOwnerRecord, // tokenOwnerRecord
        this.provider.wallet.publicKey, // payer
        this.provider.wallet.publicKey, // createAuthority
        undefined // voterWeightRecord (optional)
      );

      const signature = await this.provider.sendAndConfirm(tx);

      console.log(`✅ Program governance created successfully`);
      console.log(`   Transaction: ${signature}`);
      console.log(`   Realm: ${options.realm}`);
      console.log(`   Governed Program: ${options.governedProgram || "None (general governance)"}`);
      console.log(`   Governance Program: ${this.networkConstants.GOVERNANCE_ADDRESS.toString()}`);
      console.log(`   Token Owner Record: ${tokenOwnerRecord.toString()}`);
      console.log(`   Governing Token Mint: ${this.networkConstants.CRNCH_TOKEN.toString()}`);

      this.displayActionComplete("Creating program governance");
    } catch (error) {
      console.error("Error creating program governance:", error);
      throw error;
    }
  }
}

export function createGovernanceCommand() {
  return new Command("create-governance")
    .description("Create a governance for a realm (optionally governing a specific program)")
    .requiredOption("--realm <address>", "Address of the realm")
    .option("--governed-program <address>", "Address of the program to be governed (optional)")
    .option(
      "--community-vote-threshold <percentage>",
      "Community vote threshold percentage",
      "10"
    )
    .option(
      "--min-community-tokens-percentage <percentage>",
      "Minimum community tokens percentage to create proposal",
      "1"
    )
    .option(
      "--min-instruction-hold-up-time <seconds>",
      "Minimum instruction hold up time in seconds",
      "0"
    )
    .option(
      "--base-voting-time <seconds>",
      "Base voting time in seconds",
      "86400"
    )
    .option(
      "--max-voter-weight <amount>",
      "Maximum voter weight for calculating percentages",
      "1000000000000"
    )
    .option(
      "--transfer-upgrade-authority",
      "Transfer upgrade authority to governance",
      false
    )
    .option(
      "--voting-cool-off-time <seconds>",
      "Voting cool off time in seconds",
      "0"
    )
    .option(
      "--deposit-exempt-proposal-count <count>",
      "Number of deposit exempt proposals",
      "100"
    )
    .action(async (options, command) => {
      const opts = command.parent?.opts() || {};
      const cmd = new CreateGovernanceCommand(opts);
      await cmd.execute(options);
    });
}