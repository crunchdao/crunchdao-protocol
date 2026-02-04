import chalk from "chalk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatTransactionWithLink,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";
import { StakingClient, formatCrunch, parseCrunch } from "@crunchdao/sdk";
import { Network } from "@crunchdao/sdk/staking-client";

const ONE_BILLION = 1_000_000_000;
const ONE_MILLION = 1_000_000;

export class DepositCommand extends BaseCommand {
  async execute(amount: number): Promise<void> {
    try {
      // Validate amount is not over 1 billion
      if (amount > ONE_BILLION) {
        console.error(chalk.red.bold("\n❌ Error: Deposit amount exceeds maximum allowed\n"));
        console.error(
          chalk.red(`  Maximum deposit: ${formatCrunch(parseCrunch(ONE_BILLION))} CRNCH`)
        );
        console.error(chalk.red(`  Requested:       ${formatCrunch(parseCrunch(amount))} CRNCH\n`));
        throw new Error(`Deposit amount ${amount} exceeds maximum of 1 billion CRNCH`);
      }

      // Warn for large amounts (over 1 million)
      if (amount >= ONE_MILLION) {
        console.log(chalk.yellow.bold("\n⚠️  Large Deposit Warning\n"));
        console.log(
          chalk.yellow(`  You are about to deposit ${formatCrunch(parseCrunch(amount))} CRNCH`)
        );
        console.log(
          chalk.yellow(`  This is a significant amount. Please verify this is correct.\n`)
        );
      }

      this.displayAction(`Depositing ${formatCrunch(parseCrunch(amount))} CRNCH`);

      const stakingClient = new StakingClient({
        connection: this.provider.connection,
        wallet: this.provider.wallet,
        network: this.network as Network,
      });

      const signature = await stakingClient.depositAmount(parseCrunch(amount));

      console.log(chalk.green.bold("\n✅ Deposit Successful\n"));

      const table = createTableWithoutBorders();
      table.push(
        [chalk.yellow("Amount:"), chalk.white(`${formatCrunch(parseCrunch(amount))} CRNCH`)],
        [
          chalk.yellow("Wallet:"),
          formatAddressWithLink(this.provider.wallet.publicKey.toBase58(), this.network),
        ],
        [chalk.yellow("Transaction:"), formatTransactionWithLink(signature, this.network)]
      );
      console.log(table.toString());

      console.log(chalk.gray("\nTokens have been deposited to your staking account."));
    } catch (error) {
      if ((error as Error).message?.includes("exceeds maximum")) {
        throw error;
      }
      console.error(chalk.red.bold("\n❌ Error depositing tokens:"), error);
      throw error;
    }
  }
}
