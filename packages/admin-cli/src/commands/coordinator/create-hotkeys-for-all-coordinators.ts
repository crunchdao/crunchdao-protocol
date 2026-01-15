import { Keypair } from "@solana/web3.js";
import { getAllCoordinators, createHotkeyForCoordinatorInstruction } from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";

export class CreateHotkeysForAllCoordinatorsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const program = this.coordinatorProgram;
      const signer = this.getSigner();

      this.displayAction("Fetching all coordinator accounts");

      const allCoordinators = await getAllCoordinators(program);
      log.info(`Found ${allCoordinators.length} coordinator accounts`);

      if (allCoordinators.length === 0) {
        log.info("No coordinator accounts found");
        return;
      }

      this.displayAction(`Creating hotkeys for ${allCoordinators.length} coordinator(s)`);

      // Batch size to avoid transaction size limits (1232 byte limit for legacy transactions)
      // Each createHotkeyForCoordinator instruction requires multiple accounts, so keep batch small
      const BATCH_SIZE = 4;
      const batches = [];

      for (let i = 0; i < allCoordinators.length; i += BATCH_SIZE) {
        batches.push(allCoordinators.slice(i, i + BATCH_SIZE));
      }

      log.info(`Processing ${batches.length} batch(es) of up to ${BATCH_SIZE} coordinators each`);

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        log.info(
          `\nProcessing batch ${batchIndex + 1}/${batches.length} (${batch.length} coordinators)`
        );

        const instructions = await Promise.all(
          batch.map(async (coordinator) => {
            const hotkey = Keypair.generate().publicKey;
            log.info(
              `Creating hotkey for coordinator: ${
                coordinator.account.name
              } (owner: ${coordinator.account.owner.toBase58()})`
            );
            log.info(`  Generated hotkey: ${hotkey.toBase58()}`);

            return await createHotkeyForCoordinatorInstruction(
              program,
              coordinator.publicKey,
              hotkey,
              signer.publicKey
            );
          })
        );

        await this.executeOrProposeInstructions(
          async () => instructions,
          `Create hotkeys for batch ${batchIndex + 1}/${batches.length} (${
            batch.length
          } coordinator(s))`
        );

        this.displayActionComplete(
          `Batch ${batchIndex + 1}/${batches.length} completed`,
          this.isMultisigMode()
        );
      }

      log.info(
        `\n✅ Successfully created/proposed hotkeys for all ${allCoordinators.length} coordinator(s)`
      );
    } catch (error) {
      log.error("❌ Error creating hotkeys for coordinators:", error);
      throw error;
    }
  }
}
