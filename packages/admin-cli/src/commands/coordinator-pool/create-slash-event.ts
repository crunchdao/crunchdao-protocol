import { BaseCommand } from "@crunchdao/shared-cli";
import { createSlashEvent, getNextSlashEventIndex, log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class CreateSlashEventCommand extends BaseCommand {
  async execute(
    coordinatorPubkey: string,
    slashRatio: number,
    delegateSlashRatio: number
  ): Promise<void> {
    try {
      const coordinator = new PublicKey(coordinatorPubkey);

      // Get the next slash event index for this coordinator
      const index = await getNextSlashEventIndex(this.coordinatorPoolProgram, coordinator);

      this.displayAction(
        `Creating slash event ${index} for coordinator ${coordinatorPubkey}`,
        `Slash ratio: ${slashRatio}%, Delegate slash ratio: ${delegateSlashRatio}%`
      );

      // Convert slash ratios given as percentages (0–100) to FRAC_64 format using: percentage * 10,000
      // e.g., input of 10 for 10% -> 10 * 10,000 = 100,000
      const slashRatioFrac64 = Math.floor(slashRatio * 10_000);
      const delegateSlashRatioFrac64 = Math.floor(delegateSlashRatio * 10_000);

      // Validate ratios are within bounds (0-100%)
      if (slashRatio < 0 || slashRatio > 100) {
        throw new Error("Slash ratio must be between 0 and 100");
      }
      if (delegateSlashRatio < 0 || delegateSlashRatio > 100) {
        throw new Error("Delegate slash ratio must be between 0 and 100");
      }

      const signature = await createSlashEvent(
        this.coordinatorPoolProgram,
        coordinator,
        index,
        slashRatioFrac64,
        delegateSlashRatioFrac64
      );

      this.displayActionComplete(
        `Slash event ${index} created for coordinator ${coordinatorPubkey}`
      );
      log.info(`Transaction signature: ${signature}`);
      log.info(`Slash event index: ${index}`);
      log.info(`Slash ratio: ${slashRatio}%`);
      log.info(`Delegate slash ratio: ${delegateSlashRatio}%`);
    } catch (error) {
      log.error("❌ Error creating slash event:", error);
      throw error;
    }
  }
}
