import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

const CRUNCH_SEED = "crunch";
const CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";

export class FixClaimRecordIndexCommand extends BaseCommand {
  async execute(crunchIdentifier: string, cruncherAddress: string): Promise<void> {
    try {
      const program = this.program;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);
      const cruncher = new PublicKey(cruncherAddress);

      log.info(
        `Fixing claim record index for cruncher ${cruncherAddress} in crunch ${crunchIdentifier}`
      );

      // Fetch current state
      const crunch = await program.account.crunch.fetch(crunchAddress);
      const coordinatorConfig = this.getCoordinatorConfigAddress();

      // Derive the claim record address
      const [claimRecordAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from(CHECKPOINT_CLAIM_RECORD_SEED), crunchAddress.toBuffer(), cruncher.toBuffer()],
        program.programId
      );

      // Fetch claim record to show before state
      const preClaimRecord = await program.account.checkpointClaimRecord.fetch(claimRecordAddress);

      // Find correct index in crunchers list
      const correctIndex = crunch.crunchers.findIndex((c: PublicKey) => c.equals(cruncher));

      if (correctIndex === -1) {
        log.error(`Cruncher ${cruncherAddress} not found in crunch.crunchers list`);
        return;
      }

      log.info(`Current index in claim record: ${preClaimRecord.cruncherIndex}`);
      log.info(`Correct index in crunchers list: ${correctIndex}`);

      if (preClaimRecord.cruncherIndex === correctIndex) {
        log.info(`Index is already correct, no action needed.`);
        return;
      }

      await this.executeOrProposeInstructions(async () => {
        const instruction = await program.methods
          .fixClaimRecordIndex(crunch.name)
          .accounts({
            signer: this.getSigner(),
            cruncher: cruncher,
          })
          .instruction();

        return [instruction];
      }, `Fix claim record index for ${cruncherAddress} in ${crunch.name}`);

      // Fetch and display post state
      const postClaimRecord = await program.account.checkpointClaimRecord.fetch(claimRecordAddress);
      log.info(
        `Index updated: ${preClaimRecord.cruncherIndex} -> ${postClaimRecord.cruncherIndex}`
      );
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
        this.program.programId
      );
      return crunchAddress;
    }
  }

  private getCoordinatorConfigAddress(): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("config")],
      this.program.programId
    );
    return address;
  }
}
