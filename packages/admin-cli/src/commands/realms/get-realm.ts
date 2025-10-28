import { Command } from "commander";
import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";
import { getRealm } from "@solana/spl-governance";

class GetRealmCommand extends BaseCommand {
  async execute(realmAddress: string): Promise<void> {
    try {
      this.displayAction(`Getting realm ${realmAddress}`);

      // Ensure we have a governance address for this network
      if (!this.networkConstants.GOVERNANCE_ADDRESS) {
        throw new Error(`No governance program address configured for network: ${this.network}`);
      }

      const realmPubkey = new PublicKey(realmAddress);

      // Use the SPL Governance SDK to fetch and decode the realm
      const realm = await getRealm(this.provider.connection, realmPubkey);

      console.log(`✅ Realm decoded successfully:`);
      console.log(`   Address: ${realmPubkey.toString()}`);
      console.log(`   Name: "${realm.account.name}"`);
      console.log(`   Authority: ${realm.account.authority?.toString() || "None"}`);
      console.log(`   Community Mint: ${realm.account.communityMint.toString()}`);
      console.log(`   Config:`);
      console.log(
        `     Use Community Voter Weight Addin: ${realm.account.config.useCommunityVoterWeightAddin}`
      );
      console.log(
        `     Use Max Community Voter Weight Addin: ${realm.account.config.useMaxCommunityVoterWeightAddin}`
      );
      console.log(
        `     Min Community Tokens to Create Governance: ${realm.account.config.minCommunityTokensToCreateGovernance.toString()}`
      );
      console.log(
        `     Community Mint Max Vote Weight Source: ${JSON.stringify(
          realm.account.config.communityMintMaxVoteWeightSource
        )}`
      );

      if (realm.account.config.councilMint) {
        console.log(`     Council Mint: ${realm.account.config.councilMint.toString()}`);
      }

      if (this.resolvedOptions.output === "json") {
        console.log(
          JSON.stringify(
            {
              address: realmPubkey.toString(),
              name: realm.account.name,
              authority: realm.account.authority?.toString(),
              communityMint: realm.account.communityMint.toString(),
              config: {
                useCommunityVoterWeightAddin: realm.account.config.useCommunityVoterWeightAddin,
                useMaxCommunityVoterWeightAddin:
                  realm.account.config.useMaxCommunityVoterWeightAddin,
                minCommunityTokensToCreateGovernance:
                  realm.account.config.minCommunityTokensToCreateGovernance.toString(),
                communityMintMaxVoteWeightSource:
                  realm.account.config.communityMintMaxVoteWeightSource,
                councilMint: realm.account.config.councilMint?.toString(),
              },
            },
            null,
            2
          )
        );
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
    .action(async function (realmAddress: string) {
      const opts = this.parent?.opts() || {};
      const cmd = new GetRealmCommand(opts);
      await cmd.execute(realmAddress);
    });
}
