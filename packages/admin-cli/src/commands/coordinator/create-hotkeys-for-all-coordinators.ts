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

      const instructions = await Promise.all(
        allCoordinators.map(async (coordinator) => {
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
        `Create hotkeys for ${allCoordinators.length} coordinator(s)`
      );

      this.displayActionComplete(
        `Creating hotkeys for ${allCoordinators.length} coordinator(s)`,
        this.isMultisigMode()
      );

      log.info(
        `✅ Successfully created/proposed hotkeys for ${allCoordinators.length} coordinator(s)`
      );
    } catch (error) {
      log.error("❌ Error creating hotkeys for coordinators:", error);
      throw error;
    }
  }
}
