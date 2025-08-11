import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { EnhancedBaseCommand } from "../../../../shared/output";

export class StartCommand extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.program,
    });

    try {
      const tx = await crunchService.startCrunch(crunchName);
      this.success("Crunch started successfully", {
        transaction: tx,
        crunchName: crunchName
      });
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}