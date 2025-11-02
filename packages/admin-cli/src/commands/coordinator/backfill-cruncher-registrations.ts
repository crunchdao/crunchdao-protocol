import { BaseCommand } from "@crunchdao/shared-cli";
import { AnchorProvider } from "@coral-xyz/anchor";
import { log } from "@crunchdao/sdk";
import { PublicKey, SystemProgram } from "@solana/web3.js";

type BackfillOptions = {
  crunch?: string;
  dryRun?: boolean;
  force?: boolean;
};

export class BackfillCruncherRegistrationsCommand extends BaseCommand {
  async execute(options: BackfillOptions): Promise<void> {
    try {
      const provider = this.program.provider as AnchorProvider;
      const allCrunches = await this.program.account.crunch.all();

      const parsedCrunchFilter = this.parsePublicKey(options.crunch);
      const nameFilter = parsedCrunchFilter ? null : options.crunch?.trim();

      const crunchesToProcess = allCrunches.filter(({ publicKey, account }) => {
        if (!options.crunch) {
          return true;
        }

        if (parsedCrunchFilter) {
          return publicKey.equals(parsedCrunchFilter);
        }

        return account.name === nameFilter;
      });

      if (crunchesToProcess.length === 0) {
        log.warn("No crunch accounts matched the provided filter. Nothing to do.");
        return;
      }

      const dryRun = !!options.dryRun;
      const force = !!options.force;
      const summary: {
        crunch: string;
        processed: number;
        updated: number;
        skipped: number;
      }[] = [];

      for (const { publicKey: crunchAddress, account: crunchAccount } of crunchesToProcess) {
        this.displayAction(
          dryRun ? "Scanning crunch for missing registrations" : "Backfilling crunch registrations",
          `${crunchAccount.name} (${crunchAddress.toBase58()})`
        );

        let processed = 0;
        let updated = 0;
        let skipped = 0;

        for (let index = 0; index < crunchAccount.crunchers.length; index += 1) {
          const cruncherAddress = crunchAccount.crunchers[index];
          processed += 1;

          const [cruncherRegistrationsAddress] = PublicKey.findProgramAddressSync(
            [Buffer.from("cruncher_registrations"), cruncherAddress.toBuffer()],
            this.program.programId
          );

          const [crunchRegistrationStateAddress] = PublicKey.findProgramAddressSync(
            [Buffer.from("crunch_registration_state"), crunchAddress.toBuffer()],
            this.program.programId
          );

          const alreadyRegistered = await this.registrationExists(
            cruncherRegistrationsAddress,
            crunchAddress
          );

          if (alreadyRegistered && !force) {
            skipped += 1;
            continue;
          }

          const message = `  ${
            dryRun ? "[DRY RUN] " : ""
          }${alreadyRegistered ? "Refreshing" : "Missing entry for"} cruncher ${cruncherAddress.toBase58()} (index ${index})`;

          if (dryRun) {
            console.log(message);
            updated += 1;
            continue;
          }

          console.log(`${message} – submitting backfill instruction...`);
          await this.executeOrProposeInstructions(async () => {
            const instruction = await this.program.methods
              .backfillCruncherRegistration(crunchAccount.name, index)
              .accounts({
                signer: provider.wallet.publicKey,
                crunch: crunchAddress,
                cruncher: cruncherAddress,
                cruncherRegistrations: cruncherRegistrationsAddress,
                crunchRegistrationState: crunchRegistrationStateAddress,
                systemProgram: SystemProgram.programId,
              })
              .instruction();

            return [instruction];
          }, `Backfill cruncher registration for ${crunchAccount.name}`);

          updated += 1;
        }

        summary.push({
          crunch: `${crunchAccount.name} (${crunchAddress.toBase58()})`,
          processed,
          updated,
          skipped,
        });

        this.displayActionComplete(
          dryRun
            ? "Scan complete – missing registrations listed above"
            : "Backfill complete for crunch",
          this.isMultisigMode()
        );
      }

      if (summary.length > 0) {
        console.log("\nSummary:");
        summary.forEach((entry) => {
          console.log(
            `- ${entry.crunch}: processed ${entry.processed}, updated ${entry.updated}, skipped ${entry.skipped}`
          );
        });
      }
    } catch (error) {
      this.handleError(error);
    }
  }

  private parsePublicKey(value?: string): PublicKey | null {
    if (!value) {
      return null;
    }
    try {
      return new PublicKey(value);
    } catch {
      return null;
    }
  }

  private async registrationExists(
    cruncherRegistrationsAddress: PublicKey,
    crunchAddress: PublicKey
  ): Promise<boolean> {
    try {
      const account = await this.program.account.cruncherRegistrations.fetch(
        cruncherRegistrationsAddress
      );
      return account.registrations.some((entry) => entry.crunch.equals(crunchAddress));
    } catch (error: any) {
      const message = error?.message ?? "";
      if (
        message.includes("Account does not exist") ||
        message.includes("does not exist in the storage")
      ) {
        return false;
      }
      throw error;
    }
  }
}
