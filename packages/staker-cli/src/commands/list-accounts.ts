import { BaseCommand, createTable } from "@crunchdao/shared-cli";
import chalk from "chalk";

export class ListAccountsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const stakingAccounts = await this.stakingProgram.account.stakingAccount.all();

      if (this.resolvedOptions.output === "json") {
        this.output({
          accounts: stakingAccounts.map((acc) => ({
            publicKey: acc.publicKey.toBase58(),
            userKey: acc.account.userKey.toBase58(),
            coordinatorKey: acc.account.coordinatorKey.toBase58(),
            nextIndex: acc.account.nextIndex,
          })),
          total: stakingAccounts.length,
        });
      } else {
        console.log(chalk.cyan.bold("\n📋 All Staking Accounts"));
        console.log(chalk.gray("═".repeat(120)));
        console.log(`Total accounts: ${stakingAccounts.length}\n`);

        const table = createTable({
          colWidths: [50, 50, 15],
        });

        table.push([
          chalk.yellow("User"),
          chalk.yellow("Coordinator"),
          chalk.yellow("Next Index"),
        ]);

        stakingAccounts.forEach((account) => {
          table.push([
            chalk.white(account.account.userKey.toBase58()),
            chalk.cyan(account.account.coordinatorKey.toBase58()),
            chalk.gray(account.account.nextIndex.toString()),
          ]);
        });

        console.log(table.toString());
        console.log();
      }
    } catch (error) {
      console.error("❌ Error listing staking accounts:", error);
      throw error;
    }
  }
}
