import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { getCrunchesForCoordinatorWallet } from "@crunchdao/sdk";
import { log, formatMicroUsdcToUsdc } from "@crunchdao/sdk";
import { formatAddressWithLink } from "@crunchdao/shared-cli";
import { createTable } from "@crunchdao/shared-cli";
import { BaseCommand } from "@crunchdao/shared-cli";
import { getAccount } from "@solana/spl-token";

// Seed from the coordinator program for registration state
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

export class ListCrunchesCommand extends BaseCommand {
  private formatStatus(status: string): string {
    switch (status.toLowerCase()) {
      case "created":
        return chalk.blue("🔵 Created");
      case "started":
        return chalk.green("🟢 Started");
      case "ended":
        return chalk.red("🔴 Ended");
      case "drained":
        return chalk.gray("🔘 Drained");
      default:
        return chalk.white(`⚪ ${status}`);
    }
  }

  private displayCrunchesInfo(crunches: any[], coordinatorAddress: string) {
    // Header with coordinator info
    console.log(chalk.cyan.bold(`\nCrunches for Coordinator: ${coordinatorAddress}`));
    console.log(chalk.gray("═".repeat(80)));

    if (crunches.length === 0) {
      console.log(chalk.yellow("No crunches found for this coordinator"));
      return;
    }

    // Main crunches table
    const crunchesTable = createTable({ colWidths: [5, 20, 15, 15, 15, 10, 20, 20, 20] });
    crunchesTable.push([
      chalk.yellow("#"),
      chalk.yellow("Name"),
      chalk.yellow("Status"),
      chalk.yellow("Payout"),
      chalk.yellow("Vault Balance"),
      chalk.yellow("Max Models"),
      chalk.yellow("Crunch Address"),
      chalk.yellow("Reward Vault"),
      chalk.yellow("Vault Authority"),
    ]);

    crunches.forEach((crunch, index) => {
      crunchesTable.push([
        chalk.white((index + 1).toString()),
        chalk.cyan(crunch.name),
        this.formatStatus(crunch.state),
        chalk.green(`${crunch.payoutAmount} USDC`),
        chalk.magenta(`${crunch.vaultBalance} USDC`),
        chalk.white(crunch.maxModels.toString()),
        formatAddressWithLink(crunch.crunchAddress, this.network),
        formatAddressWithLink(crunch.rewardVault, this.network),
        formatAddressWithLink(crunch.rewardVaultAuthority, this.network),
      ]);
    });

    console.log(crunchesTable.toString());
  }

  private displayAllCrunchesTable(crunches: any[]): void {
    console.log(chalk.cyan.bold(`\n📋 All Crunches System-wide`));
    console.log(chalk.gray("═".repeat(140)));

    if (crunches.length === 0) {
      console.log(chalk.yellow("No crunches found in the system"));
      return;
    }

    const table = createTable({
      colWidths: [25, 50, 12, 12, 12, 12, 50],
      head: [
        chalk.yellow("Name"),
        chalk.yellow("Coordinator"),
        chalk.yellow("State"),
        chalk.yellow("Crunchers"),
        chalk.yellow("Checkpoint"),
        chalk.yellow("Max Models"),
        chalk.yellow("Address"),
      ],
    });

    for (const crunch of crunches) {
      table.push([
        chalk.white(crunch.name),
        formatAddressWithLink(crunch.coordinator, this.network),
        this.formatStatus(crunch.state),
        crunch.registeredCrunchers !== null
          ? chalk.white(crunch.registeredCrunchers.toString())
          : chalk.gray("N/A"),
        chalk.white(crunch.lastCheckpointIndex.toString()),
        chalk.white(crunch.maxModelsPerCruncher.toString()),
        formatAddressWithLink(crunch.address, this.network),
      ]);
    }

    console.log(table.toString());
    console.log(chalk.gray(`\nTotal: ${crunches.length} crunches`));
  }

  private async executeAllCrunches(): Promise<void> {
    try {
      log.info("Fetching all Crunch accounts...");

      // Fetch all crunch accounts
      const crunchAccounts = await this.coordinatorProgram.account.crunch.all();

      if (crunchAccounts.length === 0) {
        console.log(chalk.yellow("\nNo crunch accounts found."));
        return;
      }

      // Sort crunch accounts by name
      crunchAccounts.sort((a, b) => a.account.name.localeCompare(b.account.name));

      // For each crunch, try to fetch its CrunchRegistrationState
      const crunchesWithRegistration = await Promise.all(
        crunchAccounts.map(async (crunchAccount) => {
          // Derive CrunchRegistrationState PDA
          const [registrationStatePda] = PublicKey.findProgramAddressSync(
            [Buffer.from(CRUNCH_REGISTRATION_STATE_SEED), crunchAccount.publicKey.toBuffer()],
            this.coordinatorProgram.programId
          );

          let nextIndex: number | null = null;
          try {
            const registrationState =
              await this.coordinatorProgram.account.crunchRegistrationState.fetch(
                registrationStatePda
              );
            nextIndex = registrationState.nextIndex;
          } catch {
            // Registration state may not exist for older crunches
            nextIndex = null;
          }

          return {
            address: crunchAccount.publicKey.toBase58(),
            name: crunchAccount.account.name,
            coordinator: crunchAccount.account.coordinator.toBase58(),
            state: Object.keys(crunchAccount.account.state)[0],
            lastCheckpointIndex: crunchAccount.account.lastCheckpointIndex,
            maxModelsPerCruncher: crunchAccount.account.maxModelsPerCruncher,
            registeredCrunchers: nextIndex,
          };
        })
      );

      if (this.resolvedOptions.output === "json") {
        // JSON output
        this.output({
          totalCrunches: crunchesWithRegistration.length,
          crunches: crunchesWithRegistration,
        });
      } else {
        // Table display
        this.displayAllCrunchesTable(crunchesWithRegistration);
      }

      log.info(`Found ${crunchesWithRegistration.length} crunch accounts`);
    } catch (error) {
      log.error("Error fetching all crunches:", error);
      this.handleError(error);
    }
  }

  async execute(ownerWallet?: string, options?: { all?: boolean }): Promise<void> {
    // If --all flag is provided, list all crunches system-wide
    if (options?.all) {
      return this.executeAllCrunches();
    }

    try {
      const walletAddress = ownerWallet ? new PublicKey(ownerWallet) : this.getSigner();

      const crunches = await getCrunchesForCoordinatorWallet(
        this.coordinatorProgram,
        walletAddress
      );

      const crunchList = await Promise.all(
        crunches.map(async (crunch) => {
          // Derive reward vault authority PDA
          const [rewardVaultAuthority] = PublicKey.findProgramAddressSync(
            [Buffer.from("crunch_deposit_authority"), crunch.publicKey.toBuffer()],
            this.coordinatorProgram.programId
          );

          // Fetch vault balance
          let vaultBalance = "0";
          try {
            const vaultAccount = await getAccount(
              this.provider.connection,
              crunch.account.rewardVault
            );
            vaultBalance = formatMicroUsdcToUsdc(Number(vaultAccount.amount), 0, false);
          } catch (error) {
            log.debug(`Failed to fetch vault balance for ${crunch.account.name}:`, error);
          }

          return {
            name: crunch.account.name,
            state: Object.keys(crunch.account.state)[0],
            payoutAmount: formatMicroUsdcToUsdc(crunch.account.payoutAmount.toNumber(), 0, false),
            vaultBalance,
            maxModels: crunch.account.maxModelsPerCruncher,
            coordinatorAddress: crunch.account.coordinator.toBase58(),
            crunchAddress: crunch.publicKey.toBase58(),
            rewardVault: crunch.account.rewardVault.toBase58(),
            rewardVaultAuthority: rewardVaultAuthority.toBase58(),
            // Enhanced data for JSON output
            coordinator: formatAddressWithLink(crunch.account.coordinator.toBase58(), this.network),
          };
        })
      );

      const enhancedOutput = {
        coordinatorAddress: walletAddress.toBase58(),
        totalCrunches: crunchList.length,
        crunches: crunchList,
      };

      // Output based on format preference
      if (this.resolvedOptions.output === "json") {
        this.output(enhancedOutput);
      } else {
        // Create beautiful table output
        if (crunchList.length === 0) {
          console.log(chalk.yellow("\nNo crunches found for this coordinator"));
          console.log(chalk.gray(`Coordinator: ${walletAddress.toBase58()}`));
        } else {
          this.displayCrunchesInfo(crunchList, walletAddress.toBase58());
        }
      }
    } catch (error) {
      log.error("Error fetching crunches:", error);
      this.handleError(error);
    }
  }
}
