import { BaseCommand } from "@crunchdao/shared-cli";
import { getAllDelegationRecordsForCoordinator, slashDelegationRecord, log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
import { StakingIDL } from "@crunchdao/programs";

export class SlashDelegationsCommand extends BaseCommand {
  async execute(coordinatorPubkey: string, slashEventIndex: number): Promise<void> {
    try {
      const coordinator = new PublicKey(coordinatorPubkey);
      const stakingProgramId = new PublicKey(StakingIDL.address);

      this.displayAction(
        `Fetching all delegation records for coordinator ${coordinatorPubkey}`,
        `Slash event index: ${slashEventIndex}`
      );

      // Get all delegation records for this coordinator
      const delegationRecords = await getAllDelegationRecordsForCoordinator(
        this.stakingProgram,
        this.provider,
        stakingProgramId,
        coordinator
      );

      if (delegationRecords.length === 0) {
        log.info("No delegation records found for this coordinator");
        return;
      }

      log.info(`Found ${delegationRecords.length} delegation records to process`);

      let successCount = 0;
      let skipCount = 0;
      let errorCount = 0;

      // Process each delegation record
      for (let i = 0; i < delegationRecords.length; i++) {
        const { stakeAccount } = delegationRecords[i];

        log.info(`\nProcessing ${i + 1}/${delegationRecords.length}: ${stakeAccount.toBase58()}`);

        try {
          const signature = await slashDelegationRecord(
            this.coordinatorPoolProgram,
            this.stakingProgram,
            coordinator,
            stakeAccount,
            slashEventIndex
          );

          log.info(`✓ Slashed successfully. Tx: ${signature}`);
          successCount++;
        } catch (error: any) {
          // Check if the error is because the slash event was already processed or expired
          if (
            error.message?.includes("WrongSlashEventOrder") ||
            error.message?.includes("expired")
          ) {
            log.info(`⊘ Skipped (already processed or expired)`);
            skipCount++;
          } else {
            log.error(`✗ Error: ${error.message || error}`);
            errorCount++;
          }
        }
      }

      this.displayActionComplete(
        `Slash processing complete: ${successCount} slashed, ${skipCount} skipped, ${errorCount} errors`
      );

      log.info(`\nSummary:`);
      log.info(`  Total delegation records: ${delegationRecords.length}`);
      log.info(`  Successfully slashed: ${successCount}`);
      log.info(`  Skipped: ${skipCount}`);
      log.info(`  Errors: ${errorCount}`);
    } catch (error) {
      log.error("❌ Error slashing delegations:", error);
      throw error;
    }
  }
}
