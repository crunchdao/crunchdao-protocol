import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
import * as fs from "fs";
import * as path from "path";

const CRUNCH_SEED = "crunch";

export class ExportCrunchersCommand extends BaseCommand {
  async execute(crunchIdentifier: string, outputFile: string): Promise<void> {
    try {
      const program = this.coordinatorprogram;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);
      const crunch = await program.account.crunch.fetch(crunchAddress);

      log.info(`Fetching crunchers from crunch: ${crunch.name}`);
      log.info(`Crunch address: ${crunchAddress.toString()}`);
      log.info(`Total crunchers: ${crunch.crunchers.length}`);

      // Extract cruncher addresses
      const cruncherAddresses = crunch.crunchers.map((cruncher: PublicKey) => cruncher.toString());

      // Write to file
      const outputPath = path.resolve(outputFile);
      fs.writeFileSync(outputPath, cruncherAddresses.join("\n"));

      log.info(`✅ Exported ${cruncherAddresses.length} cruncher addresses to ${outputPath}`);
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
        this.coordinatorprogram.programId
      );
      return crunchAddress;
    }
  }
}
