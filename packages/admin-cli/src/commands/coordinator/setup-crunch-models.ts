import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class SetupCrunchModelsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const program = this.coordinatorProgram;
      const signer = this.getSigner();

      this.displayAction("Fetching all crunch accounts");

      const allCrunches = await program.account.crunch.all();
      log.info(`Found ${allCrunches.length} crunch accounts`);

      if (allCrunches.length === 0) {
        log.info("No crunch accounts found");
        return;
      }

      this.displayAction("Checking which crunches need CrunchModelsConfig setup");

      const crunchesNeedingSetup = await Promise.all(
        allCrunches.map(async (crunch) => {
          const crunchModelsConfigAddress = this.getCrunchModelsConfigAddress(crunch.publicKey);

          try {
            await program.account.crunchModelsConfig.fetch(crunchModelsConfigAddress);
            return null;
          } catch {
            return {
              address: crunch.publicKey,
              name: crunch.account.name,
            };
          }
        })
      );

      const filtered = crunchesNeedingSetup.filter((c) => c !== null);

      if (filtered.length === 0) {
        log.info("✅ All crunches already have CrunchModelsConfig setup");
        return;
      }

      log.info(`Found ${filtered.length} crunch(es) needing CrunchModelsConfig setup:`);
      filtered.forEach((c) => {
        log.info(`  - ${c.name} (${c.address.toBase58()})`);
      });

      const BATCH_SIZE = 4;
      const batches = [];

      for (let i = 0; i < filtered.length; i += BATCH_SIZE) {
        batches.push(filtered.slice(i, i + BATCH_SIZE));
      }

      log.info(`\nProcessing ${batches.length} batch(es) of up to ${BATCH_SIZE} crunches each`);

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = batches[batchIndex];
        log.info(
          `\nProcessing batch ${batchIndex + 1}/${batches.length} (${batch.length} crunches)`
        );

        await this.executeOrProposeInstructions(async () => {
          const instructions = await Promise.all(
            batch.map(async (crunch) => {
              log.info(`  Creating instruction for crunch: ${crunch.name}`);
              return await program.methods
                .setupCrunchModels(crunch.name)
                .accounts({
                  signer: signer.publicKey,
                })
                .instruction();
            })
          );
          return instructions;
        }, `Setup CrunchModelsConfig for batch ${batchIndex + 1}/${batches.length} (${batch.length} crunch(es))`);

        this.displayActionComplete(
          `Batch ${batchIndex + 1}/${batches.length} completed`,
          this.isMultisigMode()
        );
      }

      log.info(
        `\n✅ Successfully created/proposed CrunchModelsConfig for ${filtered.length} crunch(es)`
      );
    } catch (error) {
      log.error("❌ Error setting up CrunchModelsConfig:", error);
      throw error;
    }
  }

  private getCrunchAddress(crunchName: string): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("crunch"), Buffer.from(crunchName)],
      this.coordinatorProgram.programId
    );
    return address;
  }

  private getCrunchModelsConfigAddress(crunch: PublicKey): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("crunch_models_config"), crunch.toBuffer()],
      this.coordinatorProgram.programId
    );
    return address;
  }
}
