import { BaseCommand } from "../../../../shared/commands/base-command";
import { Transaction, PublicKey } from "@solana/web3.js";
import {
  GoverningTokenType,
  MintMaxVoteWeightSource,
  PROGRAM_VERSION,
  withCreateRealm,
} from "@solana/spl-governance";
import { BN } from "bn.js";
import log from "../../../../../lib/utils/logging";

export class CreateRealmCommand extends BaseCommand {
  async execute(): Promise<void> {
    this.displayAction("Creating governance realm");

    try {
      // Ensure we have a governance address for this network
      if (!this.networkConstants.GOVERNANCE_ADDRESS) {
        throw new Error(`No governance program address configured for network: ${this.network}`);
      }

      const tx = new Transaction();

      await withCreateRealm(
        tx.instructions,
        this.networkConstants.GOVERNANCE_ADDRESS, // Address of the governance program
        PROGRAM_VERSION, // Version of the on-chain governance program
        "CrunchDAO Governance", // Name of the realm
        this.provider.wallet.publicKey, // Address of the realm authority
        this.networkConstants.CRNCH_TOKEN, // Address of the CRNCH token
        this.provider.wallet.publicKey, // Address of the payer
        undefined, // No council mint
        MintMaxVoteWeightSource.FULL_SUPPLY_FRACTION, // Use full supply for max vote weight
        new BN("18446744073709551615"), // u64::MAX
        {
          tokenType: GoverningTokenType.Dormant, // Users should never deposit tokens but instead use the staking program
        },
        undefined // No council mint
      );

      const signature = await this.provider.sendAndConfirm(tx);

      log.info(`✅ Governance realm created successfully`);
      log.info(`   Transaction: ${signature}`);
      log.info(`   Realm name: CrunchDAO Governance`);
      log.info(`   Token mint: ${this.networkConstants.CRNCH_TOKEN.toString()}`);
      log.info(`   Governance program: ${this.networkConstants.GOVERNANCE_ADDRESS.toString()}`);

      this.displayActionComplete("Creating governance realm");
    } catch (error) {
      log.error("Error creating governance realm:", error);
      throw error;
    }
  }
}