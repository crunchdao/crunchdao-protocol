import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";

export class StartCommand extends BaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.program,
    });

    try {
      const tx = await crunchService.startCrunch(crunchName);
      log.info("Started crunch", tx);
    } catch (error) {
      log.error("Error starting crunch:", error);
    }
  }
}
