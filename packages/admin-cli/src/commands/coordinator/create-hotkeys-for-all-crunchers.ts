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

      const instructions = await Promise.all(
        allCrunchers.map(async (cruncher) => {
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
        `Create hotkeys for ${allCrunchers.length} cruncher(s)`
      );

      this.displayActionComplete(
        `Creating hotkeys for ${allCrunchers.length} cruncher(s)`,
        this.isMultisigMode()
      );

      log.info(`✅ Successfully created/proposed hotkeys for ${allCrunchers.length} cruncher(s)`);
    } catch (error) {
      log.error("❌ Error creating hotkeys for crunchers:", error);
      throw error;
    }
  }
}
