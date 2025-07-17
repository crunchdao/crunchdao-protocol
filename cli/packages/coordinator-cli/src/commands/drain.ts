import { BaseCommand } from "../../../../shared/index";
import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { getAccount } from "@solana/spl-token";
import log from "../../../../../lib/utils/logging";

export class DrainCommand extends BaseCommand {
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

  async execute(crunchName: string, network?: string, showSolscan?: boolean): Promise<void> {
    try {
      const crunchService = this.getCrunchService();
      const crunchAccountService = this.getCrunchAccountService();

      log.info("Draining usdc from crunch", crunchName);

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunch = await crunchAccountService.getCrunch(crunchAddress);

      const tokenAccount = await getAccount(this.provider.connection, crunch.rewardVault);
      console.log("tokenAccount amount", tokenAccount.amount);

      const tx = await crunchService.drainUsdcFromCrunch(crunchName);

      console.log("drain_usdc on token account, tx", crunch.rewardVault.toBase58(), tx);

      if (showSolscan) {
        const solScanTxLink = (tx: string) => `https://solscan.io/tx/${tx}?cluster=${network}`;
        const solScanAddressLink = (address: string) =>
          `https://solscan.io/address/${address}?cluster=${network}`;

        console.log("solscan transaction link", solScanTxLink(tx));
        console.log(
          "solscan token account link",
          solScanAddressLink(crunch.rewardVault.toBase58())
        );
      }
    } catch (error) {
      log.error("Error draining USDC:", error);
    }
  }
}
