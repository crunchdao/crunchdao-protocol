import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

const CRUNCH_SEED = "crunch";
const CRUNCHER_SEED = "cruncher";
const CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";

export class ShowClaimRecordCommand extends BaseCommand {
  async execute(crunchIdentifier: string, walletAddress: string): Promise<void> {
    try {
      const program = this.coordinatorProgram;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);
      const crunch = await program.account.crunch.fetch(crunchAddress);
      const wallet = new PublicKey(walletAddress);

      log.info(`Crunch: ${crunch.name}`);
      log.info(`Crunch address: ${crunchAddress.toString()}`);
      log.info(`Wallet address: ${walletAddress}`);

      // Derive Cruncher PDA
      const [cruncherAddress, cruncherBump] = PublicKey.findProgramAddressSync(
        [Buffer.from(CRUNCHER_SEED), wallet.toBuffer()],
        program.programId
      );

      log.info(`\nCruncher PDA: ${cruncherAddress.toString()}`);
      log.info(`Cruncher bump: ${cruncherBump}`);

      // Derive CheckpointClaimRecord PDA
      const [claimRecordAddress, claimRecordBump] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(CHECKPOINT_CLAIM_RECORD_SEED),
          crunchAddress.toBuffer(),
          cruncherAddress.toBuffer(),
        ],
        program.programId
      );

      log.info(`\nCheckpointClaimRecord PDA: ${claimRecordAddress.toString()}`);
      log.info(`CheckpointClaimRecord bump: ${claimRecordBump}`);

      // Fetch the CheckpointClaimRecord
      try {
        const claimRecord = await program.account.checkpointClaimRecord.fetch(claimRecordAddress);

        log.info("\n=== CheckpointClaimRecord Data ===");
        log.info(`Cruncher Index: ${claimRecord.cruncherIndex}`);
        log.info(`Crunch: ${claimRecord.crunch.toString()}`);
        log.info(`Checkpoint Index: ${claimRecord.checkpointIndex}`);
        log.info(`Bump: ${claimRecord.bump}`);

        // Verify the cruncher index matches the position in crunch.crunchers
        const expectedIndex = crunch.crunchers.findIndex((c: PublicKey) =>
          c.equals(cruncherAddress)
        );
        if (expectedIndex !== -1) {
          const isMatch = expectedIndex === claimRecord.cruncherIndex;
          log.info(`\nPosition in crunch.crunchers: ${expectedIndex}`);
          log.info(`Index matches: ${isMatch ? "✅ Yes" : "❌ No (MISMATCH!)"}`);
        } else {
          log.info("\n⚠️  Cruncher not found in crunch.crunchers list");
        }
      } catch (error: any) {
        if (error.message?.includes("Account does not exist")) {
          log.info("\n❌ CheckpointClaimRecord does not exist for this wallet/crunch combination");
        } else {
          throw error;
        }
      }
    } catch (error) {
      this.handleError(error);
    }
  }

  private parseCrunchIdentifier(identifier: string): PublicKey {
    try {
      return new PublicKey(identifier);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      const [crunchAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from(CRUNCH_SEED), Buffer.from(identifier)],
        this.coordinatorProgram.programId
      );
      return crunchAddress;
    }
  }
}
