import { BaseCommand } from "../../../../shared/index";
import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import log from "../../../../../lib/utils/logging";

export class MarginCommand extends BaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  async payout(crunchName: string): Promise<void> {
    try {
      const crunchService = this.getCrunchService();
      
      log.info("Paying out margin for crunch", crunchName);
      const tx = await crunchService.payoutMargin(crunchName);
      
      console.log("withdraw_usdc tx", tx);
    } catch (error) {
      log.error("Error paying out margin:", error);
    }
  }
}