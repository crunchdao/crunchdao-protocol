import { BaseCommand } from "@crunchdao/shared-cli";
import BN from "bn.js";

/**
 * Lock a season with specific coordinators
 * Once locked, the season's coordinators cannot be changed
 * Requires reward program authority
 */
export class LockSeasonCommand extends BaseCommand {
  async execute(seasonIndex: string, coordinatorIndices: string): Promise<void> {
    try {
      this.displayAction(`Locking season ${seasonIndex}`);

      const seasonIndexBN = new BN(seasonIndex);

      // Parse coordinator indices (comma-separated string like "0,1,2")
      const coordinatorIndicesArray = coordinatorIndices
        .split(",")
        .map((idx) => parseInt(idx.trim()))
        .filter((idx) => !isNaN(idx));

      if (coordinatorIndicesArray.length === 0) {
        throw new Error(
          "No valid coordinator indices provided. Format: '0,1,2' or '0, 1, 2'"
        );
      }

      console.log(`  Coordinator indices: [${coordinatorIndicesArray.join(", ")}]`);

      // Convert to BN array as expected by the program
      const coordinatorIndicesBN = coordinatorIndicesArray.map((idx) => new BN(idx));

      const tx = await this.coordinatorPoolProgram.methods
        .lockSeason(seasonIndexBN, coordinatorIndicesBN)
        .rpc();

      this.displayActionComplete(`Season ${seasonIndex} locked: ${tx}`);
      console.log(`\nLocked with ${coordinatorIndicesArray.length} coordinator(s)`);
      console.log(`Transaction: ${tx}`);
      console.log(
        `\n💡 The season is now active and can be used for epoch advancement`
      );
    } catch (error) {
      console.error("❌ Error locking season:", error);
      throw error;
    }
  }
}
