import { BaseCommand } from "../../../../shared/index";
import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import log from "../../../../../lib/utils/logging";

export class RewardCommand extends BaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  private getCrunchAccountService() {
    return CrunchAccountServiceWithContext({
      program: this.program,
    });
  }

  async deposit(crunchName: string, amount: string): Promise<void> {
    try {
      const crunchService = this.getCrunchService();
      const crunchAccountService = this.getCrunchAccountService();
      
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      await crunchService.depositRewardUsdc(crunchAddress, parseFloat(amount));
      
      log.info("Deposited reward", { crunchName, crunchAddress: crunchAddress.toBase58(), amount });
    } catch (error) {
      log.error("Error depositing reward:", error);
    }
  }
}