import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { getAllCoordinators, getCoordinatorPoolData } from "@crunchdao/sdk";
import { formatAddressWithLink } from "@crunchdao/shared-cli";
import { createTable } from "@crunchdao/shared-cli";
import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";

// FRAC_64_MULTIPLIER from the coordinator pool program (9 decimal places)
const FRAC_64_MULTIPLIER = 1_000_000_000n;

export class ListCoordinatorsCommand extends BaseCommand {
  private formatStatus(status: string): string {
    switch (status.toLowerCase()) {
      case "active":
        return chalk.green("🟢 Active");
      case "pending":
        return chalk.yellow("🟡 Pending");
      case "rejected":
        return chalk.red("🔴 Rejected");
      default:
        return chalk.white(`⚪ ${status}`);
    }
  }

  private displayCoordinatorsTable(coordinators: any[]): void {
    console.log(chalk.cyan.bold(`\n📋 All Coordinators System-wide`));
    console.log(chalk.gray("═".repeat(140)));

    if (coordinators.length === 0) {
      console.log(chalk.yellow("No coordinators found in the system"));
      return;
    }

    const table = createTable({
      colWidths: [25, 50, 12, 12, 15, 15, 15, 50],
      head: [
        chalk.yellow("Name"),
        chalk.yellow("Authority"),
        chalk.yellow("Status"),
        chalk.yellow("Pool Reg."),
        chalk.yellow("Coord %"),
        chalk.yellow("Staker %"),
        chalk.yellow("Fund %"),
        chalk.yellow("Address"),
      ],
    });

    for (const coordinator of coordinators) {
      table.push([
        chalk.white(coordinator.name),
        formatAddressWithLink(coordinator.authority, this.network),
        this.formatStatus(coordinator.status),
        coordinator.poolRegistered ? chalk.green("✅ Yes") : chalk.gray("❌ No"),
        coordinator.emissionConfig?.coordinatorPct || chalk.gray("N/A"),
        coordinator.emissionConfig?.stakerPct || chalk.gray("N/A"),
        coordinator.emissionConfig?.crunchFundPct || chalk.gray("N/A"),
        formatAddressWithLink(coordinator.address, this.network),
      ]);
    }

    console.log(table.toString());
    console.log(chalk.gray(`\nTotal: ${coordinators.length} coordinators`));
  }

  async execute(): Promise<void> {
    try {
      log.info("Fetching all coordinator accounts...");

      // Fetch all coordinator accounts
      const coordinatorAccounts = await getAllCoordinators(this.coordinatorProgram);

      if (coordinatorAccounts.length === 0) {
        console.log(chalk.yellow("\nNo coordinator accounts found."));
        return;
      }

      // Fetch coordinator pool data to check registrations and emission configs
      let poolData;
      try {
        poolData = await getCoordinatorPoolData(this.coordinatorPoolProgram);
      } catch (error) {
        log.warn("Could not fetch coordinator pool data:", error);
        poolData = null;
      }

      // Sort coordinator accounts by name
      coordinatorAccounts.sort((a, b) => a.account.name.localeCompare(b.account.name));

      // Process each coordinator with pool registration status
      const coordinatorsWithPoolInfo = coordinatorAccounts.map((coordinatorAccount) => {
        const authority = coordinatorAccount.account.authority?.toBase58() || "Unknown";
        const status = Object.keys(coordinatorAccount.account.status || {})[0] || "Unknown";
        
        // Check if coordinator is registered in pool
        let poolRegistered = false;
        let emissionConfig = null;
        
        if (poolData && coordinatorAccount.account.authority) {
          const coordinatorIndex = poolData.coordinators.findIndex((c) => 
            c.equals(coordinatorAccount.account.authority)
          );
          poolRegistered = coordinatorIndex !== -1;
          
          if (poolRegistered) {
            const rawEmissionConfig = poolData.coordinatorEmissionsConfig[coordinatorIndex];
            
            // Convert to percentages for display
            const coordinatorPct = (Number(rawEmissionConfig.coordinatorPct) / Number(FRAC_64_MULTIPLIER)) * 100;
            const stakerPct = (Number(rawEmissionConfig.stakerPct) / Number(FRAC_64_MULTIPLIER)) * 100;
            const crunchFundPct = (Number(rawEmissionConfig.crunchFundPct) / Number(FRAC_64_MULTIPLIER)) * 100;
            
            emissionConfig = {
              coordinatorPct: `${coordinatorPct.toFixed(1)}%`,
              stakerPct: `${stakerPct.toFixed(1)}%`,
              crunchFundPct: `${crunchFundPct.toFixed(1)}%`,
              raw: {
                coordinatorPct: rawEmissionConfig.coordinatorPct.toString(),
                stakerPct: rawEmissionConfig.stakerPct.toString(),
                crunchFundPct: rawEmissionConfig.crunchFundPct.toString(),
              },
            };
          }
        }

        return {
          address: coordinatorAccount.publicKey.toBase58(),
          name: coordinatorAccount.account.name,
          authority: authority,
          status: status,
          poolRegistered: poolRegistered,
          emissionConfig: emissionConfig,
          hotkey: coordinatorAccount.account.hotkey?.toBase58() || "Unknown",
          // Enhanced data for JSON output
          raw: coordinatorAccount.account,
        };
      });

      if (this.resolvedOptions.output === "json") {
        // JSON output
        this.output({
          totalCoordinators: coordinatorsWithPoolInfo.length,
          coordinators: coordinatorsWithPoolInfo,
        });
      } else {
        // Table display
        this.displayCoordinatorsTable(coordinatorsWithPoolInfo);
      }

      log.info(`Found ${coordinatorsWithPoolInfo.length} coordinator accounts`);
    } catch (error) {
      log.error("Error fetching coordinators:", error);
      this.handleError(error);
    }
  }
}