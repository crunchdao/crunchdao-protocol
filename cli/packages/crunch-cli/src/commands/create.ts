import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";

export class CreateCommand extends BaseCommand {
  async execute(name: string, payoutAmount: string, maxModelsPerCruncher: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.program,
    });

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    const crunchData = {
      name,
      payoutAmount: parseInt(payoutAmount) || 10,
      maxModelsPerCruncher: parseInt(maxModelsPerCruncher) || 2,
    };

    log.info("Creating crunch", crunchData);
    
    try {
      const tx = await crunchService.createCrunch(crunchData);
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      log.info("Created crunch on address", crunchAddress.toBase58());
      log.info("Transaction:", tx);
    } catch (error) {
      log.error("Error creating crunch:", error);
    }
  }
}