import { Keypair } from "@solana/web3.js";
import { getAllCrunchers, createHotkeyForCruncherInstruction } from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";

export class CreateHotkeysForAllCrunchersCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const program = this.coordinatorProgram;
      const signer = this.getSigner();

      this.displayAction("Fetching all cruncher accounts");

      const allCrunchers = await getAllCrunchers(program);
      log.info(`Found ${allCrunchers.length} cruncher accounts`);

      if (allCrunchers.length === 0) {
        log.info("No cruncher accounts found");
        return;
      }

      this.displayAction(`Creating hotkeys for ${allCrunchers.length} cruncher(s)`);

      // Batch size to avoid transaction size limits (1232 byte limit for legacy transactions)
      // Each createHotkeyForCruncher instruction is ~225 bytes, so max 4 per batch to stay under 1232
      const BATCH_SIZE = 4;
      const batches = [];

      for (let i = 0; i < allCrunchers.length; i += BATCH_SIZE) {
        batches.push(allCrunchers.slice(i, i + BATCH_SIZE));
      }

      log.info(`Processing ${batches.length} batch(es) of up to ${BATCH_SIZE} crunchers each`);

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        log.info(
          `\nProcessing batch ${batchIndex + 1}/${batches.length} (${batch.length} crunchers)`
        );

        const instructions = await Promise.all(
          batch.map(async (cruncher) => {
            const hotkey = Keypair.generate().publicKey;
            log.info(
              `Creating hotkey for cruncher: ${
                cruncher.account.name
              } (wallet: ${cruncher.account.wallet.toBase58()})`
            );
            log.info(`  Generated hotkey: ${hotkey.toBase58()}`);

            return await createHotkeyForCruncherInstruction(
              program,
              cruncher.publicKey,
              hotkey,
              signer.publicKey
            );
          })
        );

        await this.executeOrProposeInstructions(
          async () => instructions,
          `Create hotkeys for batch ${batchIndex + 1}/${batches.length} (${
            batch.length
          } cruncher(s))`
        );

        this.displayActionComplete(
          `Batch ${batchIndex + 1}/${batches.length} completed`,
          this.isMultisigMode()
        );
      }

      log.info(
        `\n✅ Successfully created/proposed hotkeys for all ${allCrunchers.length} cruncher(s)`
      );
    } catch (error) {
      log.error("❌ Error creating hotkeys for crunchers:", error);
      throw error;
    }
  }
}
