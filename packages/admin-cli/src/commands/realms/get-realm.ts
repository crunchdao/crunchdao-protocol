import { Command } from "commander";
import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

// Unused but kept for future reference
// Define the Realm account structure based on the Rust code
// class RealmConfig {
//   useCommunityVoterWeightAddin: boolean;
//   useMaxCommunityVoterWeightAddin: boolean;
//   reserved: number[];
//   minCommunityTokensToCreateGovernance: string; // u64 as string
//   communityMintMaxVoteWeightSource: any;
//   councilMint: PublicKey | null;
//   communityTokenConfig: any;
//
//   constructor(fields: any) {
//     this.useCommunityVoterWeightAddin = fields.useCommunityVoterWeightAddin;
//     this.useMaxCommunityVoterWeightAddin = fields.useMaxCommunityVoterWeightAddin;
//     this.reserved = fields.reserved;
//     this.minCommunityTokensToCreateGovernance = fields.minCommunityTokensToCreateGovernance;
//     this.communityMintMaxVoteWeightSource = fields.communityMintMaxVoteWeightSource;
//     this.councilMint = fields.councilMint;
//     this.communityTokenConfig = fields.communityTokenConfig;
//   }
// }

// Unused but kept for future reference
// class RealmV2 {
//   accountType: number;
//   communityMint: PublicKey;
//   config: RealmConfig;
//   reserved: number[];
//   legacy1: number;
//   authority: PublicKey | null;
//   name: string;
//   reservedV2: number[];
//
//   constructor(fields: any) {
//     this.accountType = fields.accountType;
//     this.communityMint = new PublicKey(fields.communityMint);
//     this.config = new RealmConfig(fields.config);
//     this.reserved = fields.reserved;
//     this.legacy1 = fields.legacy1;
//     this.authority = fields.authority ? new PublicKey(fields.authority) : null;
//     this.name = fields.name;
//     this.reservedV2 = fields.reservedV2;
//   }
// }

class GetRealmCommand extends BaseCommand {
  async execute(realmAddress: string): Promise<void> {
    try {
      this.displayAction(`Getting realm ${realmAddress}`);

      // Ensure we have a governance address for this network
      if (!this.networkConstants.GOVERNANCE_ADDRESS) {
        throw new Error(`No governance program address configured for network: ${this.network}`);
      }

      const realmPubkey = new PublicKey(realmAddress);

      // Get the raw account data
      const accountInfo = await this.provider.connection.getAccountInfo(realmPubkey);
      if (!accountInfo) {
        throw new Error(`Account not found: ${realmAddress}`);
      }

      // Verify it's owned by the governance program
      if (!accountInfo.owner.equals(this.networkConstants.GOVERNANCE_ADDRESS)) {
        throw new Error(`Account is not owned by governance program. Owner: ${accountInfo.owner.toString()}`);
      }

      // Try to decode as RealmV2 using raw buffer parsing
      const data = accountInfo.data;

      try {
        // Manual parsing based on RealmV2 struct layout
        let offset = 0;

        // account_type: GovernanceAccountType (u8)
        const accountType = data.readUInt8(offset);
        offset += 1;

        // community_mint: Pubkey (32 bytes)
        const communityMint = new PublicKey(data.slice(offset, offset + 32));
        offset += 32;

        // Parse RealmConfig
        // use_community_voter_weight_addin: bool (1 byte)
        const useCommunityVoterWeightAddin = data.readUInt8(offset) === 1;
        offset += 1;

        // use_max_community_voter_weight_addin: bool (1 byte)
        const useMaxCommunityVoterWeightAddin = data.readUInt8(offset) === 1;
        offset += 1;

        // reserved: [u8; 6]
        // const configReserved = Array.from(data.slice(offset, offset + 6));
        offset += 6;

        // min_community_tokens_to_create_governance: u64 (8 bytes)
        const minCommunityTokensToCreateGovernance = data.readBigUInt64LE(offset);
        offset += 8;

        // community_mint_max_vote_weight_source: MintMaxVoteWeightSource
        // This is an enum, let's read the discriminator (4 bytes) and data
        const voteWeightSourceDiscriminator = data.readUInt32LE(offset);
        offset += 4;
        const voteWeightSourceValue = data.readBigUInt64LE(offset);
        offset += 8;

        // council_mint: Option<Pubkey> (1 byte + 32 bytes if Some)
        const hasCouncilMint = data.readUInt8(offset) === 1;
        offset += 1;
        let councilMint = null;
        if (hasCouncilMint) {
          councilMint = new PublicKey(data.slice(offset, offset + 32));
          offset += 32;
        }

        // Skip community_token_config for now (complex enum)
        // Just read the discriminator
        const tokenConfigDiscriminator = data.readUInt8(offset);
        offset += 1;

        // Skip to the main realm fields
        // reserved: [u8; 6]
        // const realmReserved = Array.from(data.slice(offset, offset + 6));
        offset += 6;

        // legacy1: u16
        // const legacy1 = data.readUInt16LE(offset);
        offset += 2;

        // authority: Option<Pubkey> (1 byte + 32 bytes if Some)
        const hasAuthority = data.readUInt8(offset) === 1;
        offset += 1;
        let authority = null;
        if (hasAuthority) {
          authority = new PublicKey(data.slice(offset, offset + 32));
          offset += 32;
        }

        // name: String (4 bytes length + string data)
        const nameLength = data.readUInt32LE(offset);
        offset += 4;
        const name = data.slice(offset, offset + nameLength).toString('utf8');
        offset += nameLength;

        console.log(`✅ Realm decoded successfully:`);
        console.log(`   Address: ${realmPubkey.toString()}`);
        console.log(`   Name: "${name}"`);
        console.log(`   Account Type: ${accountType}`);
        console.log(`   Authority: ${authority?.toString() || "None"}`);
        console.log(`   Community Mint: ${communityMint.toString()}`);
        console.log(`   Council Mint: ${councilMint?.toString() || "None"}`);
        console.log(`   Min Community Tokens to Create Governance: ${minCommunityTokensToCreateGovernance.toString()}`);
        console.log(`   Use Community Voter Weight Addin: ${useCommunityVoterWeightAddin}`);
        console.log(`   Use Max Community Voter Weight Addin: ${useMaxCommunityVoterWeightAddin}`);
        console.log(`   Vote Weight Source: Discriminator=${voteWeightSourceDiscriminator}, Value=${voteWeightSourceValue.toString()}`);
        console.log(`   Token Config Discriminator: ${tokenConfigDiscriminator}`);

        if (this.resolvedOptions.output === "json") {
          console.log(JSON.stringify({
            address: realmPubkey.toString(),
            name: name,
            accountType: accountType,
            authority: authority?.toString(),
            communityMint: communityMint.toString(),
            councilMint: councilMint?.toString(),
            minCommunityTokensToCreateGovernance: minCommunityTokensToCreateGovernance.toString(),
            useCommunityVoterWeightAddin: useCommunityVoterWeightAddin,
            useMaxCommunityVoterWeightAddin: useMaxCommunityVoterWeightAddin,
            voteWeightSource: {
              discriminator: voteWeightSourceDiscriminator,
              value: voteWeightSourceValue.toString()
            },
            tokenConfigDiscriminator: tokenConfigDiscriminator
          }, null, 2));
        }

      } catch (parseError) {
        console.error("Error parsing realm data:", parseError);
        console.log("Raw account data for debugging:");
        const firstBytes = Array.from(data.slice(0, 64)).map(b => b.toString(16).padStart(2, '0')).join(' ');
        console.log(`First 64 bytes: ${firstBytes}`);
        throw parseError;
      }

      this.displayActionComplete(`Getting realm ${realmAddress}`);
    } catch (error) {
      console.error("Error getting realm:", error);
      throw error;
    }
  }
}

export function getRealmCommand() {
  return new Command("get-realm")
    .description("Get governance realm by address")
    .argument("<address>", "Realm address (Base58)")
    .action(async (realmAddress: string) => {
      const opts = this.parent?.opts() || {};
      const cmd = new GetRealmCommand(opts);
      await cmd.execute(realmAddress);
    });
}