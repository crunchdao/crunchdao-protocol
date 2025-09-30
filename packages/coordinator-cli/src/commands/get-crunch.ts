import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { BaseCommand } from "@crunchdao/shared-cli/index";
import { formatAddressWithLink } from "@crunchdao/shared-cli/utils";
import { createTable } from "@crunchdao/shared-cli/utils/table-utils";
import {
  isAccountDoesNotExistError,
  formatMicroUsdcToUsdc,
} from "@crunchdao/shared-cli/utils/common";
import chalk from "chalk";
import { getAccount } from "@solana/spl-token";

export class GetCrunchCommand extends BaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  private displayCrunchInfo(data: any) {
    // Header with crunch name
    console.log(chalk.cyan.bold(`\nCrunch: ${data.name}`));
    console.log(chalk.gray("═".repeat(80)));

    // Main info table
    const mainTable = createTable({ colWidths: [25, 55] });

    mainTable.push(
      [chalk.yellow("Address"), formatAddressWithLink(data.address, this.network)],
      [chalk.yellow("Status"), this.formatStatus(data.state)],
      [chalk.yellow("Total Payout"), chalk.green(data.payoutAmount)],
      [chalk.yellow("Participants"), chalk.white(data.participantCount.toString())],
      [chalk.yellow("Max Models/Cruncher"), chalk.white(data.maxModelsPerCruncher.toString())],
      [chalk.yellow("Active Models"), chalk.white(data.activeModelsCount.toString())],
      [chalk.yellow("Total Checkpoints"), chalk.white(data.checkpointsTotal.toString())],
      [chalk.yellow("Last Checkpoint"), chalk.white(`#${data.lastCheckpointIndex}`)]
    );

    console.log(mainTable.toString());

    // Current checkpoint section
    if (data.currentCheckpoint) {
      console.log(chalk.cyan.bold("\nCurrent Checkpoint"));
      console.log(chalk.gray("─".repeat(60)));

      const checkpointTable = createTable({ colWidths: [20, 60] });

      checkpointTable.push(
        [chalk.yellow("Index"), chalk.white(data.currentCheckpoint.index.toString())],
        [chalk.yellow("Status"), this.formatCheckpointStatus(data.currentCheckpoint.status)],
        [
          chalk.yellow("Created"),
          chalk.white(new Date(data.currentCheckpoint.timestamp).toLocaleString()),
        ],
        [chalk.yellow("Prizes Count"), chalk.white(data.currentCheckpoint.prizesCount.toString())],
        [
          chalk.yellow("Total Prizes"),
          chalk.green(formatMicroUsdcToUsdc(data.currentCheckpoint.totalPrizeAmount)),
        ],
        [
          chalk.yellow("Address"),
          formatAddressWithLink(data.currentCheckpoint.address, this.network),
        ]
      );

      console.log(checkpointTable.toString());
    }

    // Participants section
    if (data.participantCount > 0) {
      console.log(chalk.cyan.bold("\nParticipants"));
      console.log(chalk.gray("─".repeat(80)));

      const participantTable = createTable({ colWidths: [5, 25, 30, 20] });
      participantTable.push([
        chalk.yellow("#"),
        chalk.yellow("Name"),
        chalk.yellow("Address"),
        chalk.yellow("Models"),
      ]);

      if (data.participantsWithDetails) {
        data.participantsWithDetails.slice(0, 10).forEach((participant: any, index: number) => {
          participantTable.push([
            chalk.white((index + 1).toString()),
            chalk.white(participant.name || "Unknown"),
            formatAddressWithLink(participant.address, this.network),
            chalk.cyan(participant.modelCount.toString()),
          ]);

          // Show model details if available
          if (participant.models && participant.models.length > 0) {
            participant.models.forEach((model: any) => {
              participantTable.push([
                "",
                chalk.gray("  └─ " + (model.id || "Unknown")),
                chalk.gray(formatAddressWithLink(model.address, this.network)),
                chalk.gray(model.state || "Unknown"),
              ]);
            });
          }
        });
      } else {
        // Fallback to basic display
        data.participants.slice(0, 10).forEach((participant: string, index: number) => {
          participantTable.push([
            chalk.white((index + 1).toString()),
            chalk.gray("Unknown"),
            formatAddressWithLink(participant, this.network),
            chalk.gray("0"),
          ]);
        });
      }

      if (data.participants.length > 10) {
        participantTable.push([
          chalk.gray("..."),
          chalk.gray(`and ${data.participants.length - 10} more`),
          "",
          "",
        ]);
      }

      console.log(participantTable.toString());
    }

    // Footer with vault info
    console.log(chalk.cyan.bold("\nReward Vault"));
    console.log(chalk.gray("─".repeat(40)));
    console.log(
      data.rewardVaultDisplay
        ? data.rewardVaultDisplay
        : formatAddressWithLink(data.rewardVault, this.network)
    );

    console.log(chalk.gray("\n" + "═".repeat(80)));
  }

  private formatStatus(status: string): string {
    switch (status.toLowerCase()) {
      case "created":
        return chalk.blue("🔵 Created");
      case "started":
        return chalk.green("🟢 Started");
      case "ended":
        return chalk.red("🔴 Ended");
      default:
        return chalk.white(`⚪ ${status}`);
    }
  }

  private formatCheckpointStatus(status: string): string {
    switch (status.toLowerCase()) {
      case "loadedprizes":
        return chalk.green("Loaded Prizes");
      case "processing":
        return chalk.yellow("Processing");
      case "finished":
        return chalk.green("Finished");
      default:
        return chalk.white(`${status}`);
    }
  }

  async execute(name: string): Promise<void> {
    if (!name) {
      console.error("Error: Name parameter is required");
      process.exit(400);
    }

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    try {
      const crunchService = this.getCrunchService();
      const crunch = await crunchService.getCrunch(name);

      // Get additional information
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      const fullCrunchAccount = await crunchAccountService.getCrunch(crunchAddress);

      // Get current checkpoint if available
      let currentCheckpoint = null;
      let allCheckpoints = [];

      try {
        const checkpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);
        if (checkpoint && checkpoint.account) {
          currentCheckpoint = {
            address: checkpoint.address.toBase58(),
            index: checkpoint.account.index,
            status: Object.keys(checkpoint.account.status)[0],
            timestamp: new Date(Number(checkpoint.account.timestamp) * 1000).toISOString(),
            prizesCount: checkpoint.account.prizes.length,
            totalPrizeAmount: checkpoint.account.prizes.reduce(
              (sum, prize) => sum + Number(prize.prize),
              0
            ),
          };
        }
      } catch (e) {
        // Checkpoint doesn't exist or RPC error, which is fine
        console.warn("⚠️  Could not fetch current checkpoint (RPC may be limited)");
      }

      // Get checkpoints count (with fallback for RPC errors)
      try {
        allCheckpoints = await crunchAccountService.getCheckpointsForCrunch(crunchAddress);
      } catch (e) {
        console.warn("⚠️  Could not fetch checkpoint history (RPC may be limited)");
        allCheckpoints = [];
      }

      // Get detailed participant information
      const participantsWithDetails = [];

      // First, get the crunch models to see if there are any models
      let crunchModels = null;
      let activeModelsCount = 0;
      try {
        crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
        activeModelsCount = crunchModels.account.models.length;
        console.warn(`⚠️  Found ${activeModelsCount} models in crunch`);
      } catch (e) {
        if (isAccountDoesNotExistError(e)) {
          activeModelsCount = 0;
        } else {
          console.warn("⚠️  Could not fetch crunch models");
          activeModelsCount = 0;
        }
      }

      for (const walletPubkey of fullCrunchAccount.crunchers.slice(0, 10)) {
        let cruncherName = "Unknown";
        let modelDetails = [];
        let modelCount = 0;

        // Try to get cruncher name - the walletPubkey might be the cruncher account itself
        try {
          // First try the wallet address directly (it might be the cruncher account)
          const accountInfo = await this.program.provider.connection.getAccountInfo(walletPubkey);
          if (accountInfo && accountInfo.data) {
            try {
              const decoded = this.program.account.cruncher.coder.accounts.decode(
                "cruncher",
                accountInfo.data
              );
              cruncherName = decoded.name || "Unknown";
            } catch (decodeError) {
              // If that fails, try getting the derived cruncher address
              try {
                const cruncherAddress = crunchAccountService.getCruncherAddress(walletPubkey);
                const cruncherAccountInfo =
                  await this.program.provider.connection.getAccountInfo(cruncherAddress);
                if (cruncherAccountInfo && cruncherAccountInfo.data) {
                  const cruncherDecoded = this.program.account.cruncher.coder.accounts.decode(
                    "cruncher",
                    cruncherAccountInfo.data
                  );
                  cruncherName = cruncherDecoded.name || "Unknown";
                }
              } catch (e2) {
                // Still couldn't get the name, leave as Unknown
              }
            }
          }
        } catch (e) {
          // Account fetch failed, leave as Unknown
        }

        // Get models for this cruncher
        if (crunchModels) {
          try {
            const cruncherIndex = fullCrunchAccount.crunchers.findIndex((c) =>
              c.equals(walletPubkey)
            );
            const cruncherModels = crunchModels.account.models.filter(
              (m: any) => m.cruncherIndex === cruncherIndex
            );
            modelCount = cruncherModels.length;

            for (const activeModel of cruncherModels) {
              try {
                const modelAccount = await crunchAccountService.getModelByAddress(
                  activeModel.modelKey
                );
                if (modelAccount) {
                  modelDetails.push({
                    id: modelAccount.id,
                    address: activeModel.modelKey.toString(),
                    state: Object.keys(activeModel.desiredState)[0] || "unknown",
                    signature: modelAccount.signature,
                    submissionId: modelAccount.submissionId,
                    resourceId: modelAccount.resourceId,
                  });
                }
              } catch (e) {
                // Model fetch failed, add basic info with just the key
                modelDetails.push({
                  id: "Unknown",
                  address: activeModel.modelKey.toString(),
                  state: Object.keys(activeModel.desiredState)[0] || "unknown",
                  signature: "",
                  submissionId: "",
                  resourceId: "",
                });
              }
            }
          } catch (e) {
            console.warn(`⚠️  Could not process models for cruncher ${walletPubkey.toString()}`);
          }
        }

        participantsWithDetails.push({
          name: cruncherName,
          address: walletPubkey.toString(),
          modelCount: modelCount,
          models: modelDetails,
        });
      }

      // Format state for display
      const stateKey = Object.keys(crunch.state)[0];
      const stateDisplay = stateKey.charAt(0).toUpperCase() + stateKey.slice(1);

      // Fetch reward vault balance
      let rewardVaultBalance = 0;
      let rewardVaultDisplay = crunch.rewardVault.toBase58();
      try {
        const vaultAccount = await getAccount(this.program.provider.connection, crunch.rewardVault);
        rewardVaultBalance = Number(vaultAccount.amount);
        rewardVaultDisplay = `${crunch.rewardVault.toBase58()} (${formatMicroUsdcToUsdc(rewardVaultBalance)})`;
      } catch (e) {
        // If we can't fetch the balance, just show the address
        rewardVaultDisplay = `${crunch.rewardVault.toBase58()} (Balance unavailable)`;
      }

      const enhancedOutput = {
        // Basic crunch information
        name: crunch.name,
        address: crunchAddress.toBase58(),
        state: stateDisplay,

        // Financial information
        payoutAmount: `${crunch.payoutAmount} USDC`,
        rewardVault: crunch.rewardVault.toBase58(),
        rewardVaultBalance: rewardVaultBalance,
        rewardVaultDisplay: rewardVaultDisplay,

        // Competition settings
        maxModelsPerCruncher: crunch.maxModelsPerCruncher,
        activeModelsCount: activeModelsCount,

        // Participant information
        participantCount: fullCrunchAccount.crunchers.length,
        participants: fullCrunchAccount.crunchers.map((p) => p.toBase58()),
        participantsWithDetails: participantsWithDetails,

        // Checkpoint information
        checkpointsTotal: allCheckpoints.length,
        lastCheckpointIndex: crunch.lastCheckpointIndex,
        currentCheckpoint,

        // Raw data (for debugging/advanced users)
        raw: {
          name: crunch.name,
          rewardVault: crunch.rewardVault.toBase58(),
          state: crunch.state,
          lastCheckpointIndex: crunch.lastCheckpointIndex,
          maxModelsPerCruncher: crunch.maxModelsPerCruncher,
          payoutAmount: crunch.payoutAmount,
        },
      };

      // Output based on format preference
      if (this.resolvedOptions.output === "json") {
        this.output(enhancedOutput);
      } else {
        // Create beautiful table output
        this.displayCrunchInfo(enhancedOutput);
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("Account does not exist")) {
        console.error("Error: Crunch not found");
        process.exit(404);
      }
      throw error;
    }
  }
}
