import { Command } from "commander";
import { Transaction } from "@solana/web3.js";
import {
  GoverningTokenType,
  MintMaxVoteWeightSource,
  PROGRAM_VERSION,
  withCreateRealm,
} from "@solana/spl-governance";
import { BN } from "bn.js";
import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";

class CreateRealmCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Creating governance realm");

      // Ensure we have a governance address for this network
      if (!this.networkConstants.GOVERNANCE_ADDRESS) {
        throw new Error(`No governance program address configured for network: ${this.network}`);
      }

      const tx = new Transaction();

      await withCreateRealm(
        tx.instructions,
        this.networkConstants.GOVERNANCE_ADDRESS, // Address of the governance program
        PROGRAM_VERSION, // Version of the on-chain governance program
        "CrunchDAO Governance vwr v2", // Name of the realm
        this.provider.wallet.publicKey, // Address of the realm authority
        this.networkConstants.CRNCH_TOKEN, // Address of the CRNCH token
        this.provider.wallet.publicKey, // Address of the payer
        undefined, // No council mint
        MintMaxVoteWeightSource.FULL_SUPPLY_FRACTION, // Irrelevant because we use the max voter weight plugin
        new BN(
          "18446744073709551615" // u64::MAX
        ),
        {
          voterWeightAddin: this.networkConstants.STAKING_ADDRESS, // Voter weight plugin
          maxVoterWeightAddin: this.networkConstants.STAKING_ADDRESS, // Max voter weight plugin
          tokenType: GoverningTokenType.Dormant, // Users should never deposit tokens but instead use the staking program
        },
        undefined // No council mint
      );

      const signature = await this.provider.sendAndConfirm(tx);

      console.log(`✅ Governance realm created successfully`);
      console.log(`   Transaction: ${signature}`);
      console.log(`   Realm name: CrunchDAO Governance`);
      console.log(`   Token mint: ${this.networkConstants.CRNCH_TOKEN.toString()}`);
      console.log(`   Governance program: ${this.networkConstants.GOVERNANCE_ADDRESS.toString()}`);

      this.displayActionComplete("Creating governance realm");
    } catch (error) {
      console.error("Error creating governance realm:", error);
      throw error;
    }
  }
}

export function createRealmCommand() {
  return new Command("create-realm")
    .description("Create governance realm for CrunchDAO")
    .action(async (...args) => {
      const command = args[args.length - 1];
      const opts = command.parent?.opts() || {};
      const cmd = new CreateRealmCommand(opts);
      await cmd.execute();
    });
}
