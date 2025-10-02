import { EnhancedBaseCommand } from "@crunchdao/shared-cli/output";
import { log } from "@crunchdao/crunch-client";
import * as fs from "fs";
import * as path from "path";
import chalk from "chalk";

// Tournament API response interfaces
interface PayoutDetailDto {
  id: number;
  type: string; // REWARD, BONUS
  name: string;
  value: string; // BigDecimal as string
  createdAt: string;
}

interface PayoutRecipientDto {
  userId: number;
  userLogin: string;
  userDisplayName: string | null;
  address: string;
  value: string; // BigDecimal as string
  rank: number | null;
  details: PayoutDetailDto[] | null;
}

interface PayoutCompetitionNameDto {
  name: string;
}

interface PayoutDto {
  id: number;
  competition: PayoutCompetitionNameDto | null;
  date: string; // LocalDate as string (YYYY-MM-DD)
  displayName: string;
  granted: string; // BigDecimal as string
  minimumValueThreshold: string; // BigDecimal as string
  value: string; // BigDecimal as string
  currency: {
    name: string;
    blockchain: string;
    address: string;
  };
  type: string;
  number: number | null;
  transactionHash: string | null;
  status: string; // CREATED, PENDING, PAID
  recipients: PayoutRecipientDto[] | null;
}

// CLI payout file format (expected by TournamentPayoutCommand)
interface PayoutEntry {
  wallet: string;
  amount: number; // in USDC base units (6 decimals)
  rank?: number;
  participant?: string; // user login
  memo?: string; // Memo generated from payout details
}

interface PayoutFile {
  tournamentId: string;
  date: string;
  environment: "prod" | "test"; // API environment used to fetch the data
  payouts: PayoutEntry[];
}

export class FetchTournamentPayoutCommand extends EnhancedBaseCommand {
  async execute(payoutId: string, outputPath?: string, isProd: boolean = false): Promise<void> {
    try {
      this.displayAction("Fetching tournament payout data", `ID: ${payoutId}`);

      // Validate payout ID
      if (!payoutId || !/^\d+$/.test(payoutId)) {
        throw new Error("Invalid payout ID. Must be a positive integer.");
      }

      // Fetch payout data from tournament API
      const payoutData = await this.fetchPayoutFromAPI(payoutId, isProd);

      // Convert to CLI format
      const cliFormat = this.convertToCliFormat(payoutData, isProd);

      // Determine output path
      const finalOutputPath = outputPath || this.generateOutputPath(payoutData);

      // Write to file
      this.writePayoutFile(cliFormat, finalOutputPath);

      this.displaySuccessMessage(cliFormat, finalOutputPath, payoutData, isProd);
    } catch (error) {
      log.error("Error fetching tournament payout:", error);
      this.handleError(error);
    }
  }

  private async fetchPayoutFromAPI(payoutId: string, isProd: boolean): Promise<PayoutDto> {
    const API_BASE_URL = isProd ? "https://api.hub.crunchdao.com" : "https://api.hub.crunchdao.io";

    const url = `${API_BASE_URL}/v5/payouts/${payoutId}`;

    try {
      log.info(`Fetching payout data from: ${url} (${isProd ? "production" : "staging"})`);

      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
      });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(`Payout with ID ${payoutId} not found`);
        } else if (response.status === 500) {
          throw new Error(`Server error when fetching payout ${payoutId}`);
        } else {
          throw new Error(`Failed to fetch payout data: ${response.status} ${response.statusText}`);
        }
      }

      const payoutData = (await response.json()) as PayoutDto;
      log.info(`Successfully fetched payout data for ID ${payoutId}`);

      return payoutData;
    } catch (error) {
      if (error instanceof TypeError && error.message.includes("fetch")) {
        throw new Error(`Network error: Unable to connect to ${url}`);
      }
      throw error;
    }
  }

  private convertToCliFormat(payoutData: PayoutDto, isProd: boolean): PayoutFile {
    // Validate that we have recipients
    if (!payoutData.recipients || payoutData.recipients.length === 0) {
      throw new Error("Payout has no recipients");
    }

    // Validate currency is USDC on Solana blockchain
    if (payoutData.currency.name.toLowerCase() !== "usdc.sol") {
      throw new Error(`Only USDC.SOL payouts are supported. Found: ${payoutData.currency.name}`);
    }

    if (payoutData.currency.blockchain.toUpperCase() !== "SOLANA") {
      throw new Error(
        `Only Solana blockchain payouts are supported. Found: ${payoutData.currency.blockchain}`
      );
    }

    // Validate payout status - should not be already paid
    if (payoutData.status.toUpperCase() === "PAID") {
      throw new Error(
        `Payout has already been paid and cannot be processed again. Status: ${payoutData.status}`
      );
    }

    // Validate that status is one of the expected values
    const validStatuses = ["CREATED", "PENDING"];
    if (!validStatuses.includes(payoutData.status.toUpperCase())) {
      throw new Error(
        `Invalid payout status: ${payoutData.status}. Expected one of: ${validStatuses.join(", ")}`
      );
    }

    // Convert recipients to CLI format
    const payouts: PayoutEntry[] = payoutData.recipients.map((recipient) => {
      // Convert value from decimal string to USDC base units (6 decimals)
      const valueDecimal = parseFloat(recipient.value);
      const amountInBaseUnits = Math.round(valueDecimal * Math.pow(10, 6)); // USDC has 6 decimals

      if (amountInBaseUnits <= 0) {
        throw new Error(
          `Invalid payout amount for recipient ${recipient.userLogin}: ${recipient.value}`
        );
      }

      return {
        wallet: recipient.address,
        amount: amountInBaseUnits,
        rank: recipient.rank || undefined,
        participant: recipient.userLogin,
        memo: this.generateMemoFromDetails(recipient.details),
      };
    });

    // Sort by rank if available
    payouts.sort((a, b) => {
      if (a.rank && b.rank) {
        return a.rank - b.rank;
      } else if (a.rank && !b.rank) {
        return -1;
      } else if (!a.rank && b.rank) {
        return 1;
      }
      return 0;
    });

    // Determine tournament ID
    const tournamentId =
      payoutData.competition?.name || payoutData.displayName || `payout-${payoutData.id}`;

    return {
      tournamentId,
      date: payoutData.date,
      environment: isProd ? "prod" : "test",
      payouts,
    };
  }

  private generateOutputPath(payoutData: PayoutDto): string {
    const competitionName = payoutData.competition?.name || "unknown-competition";
    const sanitizedName = competitionName.replace(/[^a-zA-Z0-9-_]/g, "-").toLowerCase();
    const filename = `tournament-payout-${sanitizedName}-${payoutData.date}-${payoutData.id}.json`;
    return path.join(process.cwd(), filename);
  }

  private writePayoutFile(payoutFile: PayoutFile, outputPath: string): void {
    try {
      // Ensure directory exists
      const directory = path.dirname(outputPath);
      if (!fs.existsSync(directory)) {
        fs.mkdirSync(directory, { recursive: true });
      }

      // Write file with pretty formatting
      const jsonContent = JSON.stringify(payoutFile, null, 2);
      fs.writeFileSync(outputPath, jsonContent, "utf8");

      log.info(`Payout file written to: ${outputPath}`);
    } catch (error) {
      throw new Error(`Failed to write payout file to ${outputPath}: ${error}`);
    }
  }

  private displaySuccessMessage(
    payoutFile: PayoutFile,
    outputPath: string,
    originalData: PayoutDto,
    isProd: boolean
  ): void {
    console.log(`\n${chalk.green.bold("✅ Payout data fetched and converted successfully!")}`);

    console.log(`\n${chalk.blue.bold("Payout Summary")}`);
    console.log(`${chalk.yellow("Tournament:")} ${chalk.white(payoutFile.tournamentId)}`);
    console.log(`${chalk.yellow("Date:")} ${chalk.white(payoutFile.date)}`);
    console.log(`${chalk.yellow("Recipients:")} ${chalk.white(payoutFile.payouts.length)}`);

    const totalAmount = payoutFile.payouts.reduce((sum, p) => sum + p.amount, 0);
    const totalUSDC = totalAmount / Math.pow(10, 6);
    console.log(
      `${chalk.yellow("Total Amount:")} ${chalk.white(totalUSDC.toFixed(6))} USDC (${chalk.gray(
        totalAmount.toLocaleString()
      )} base units)`
    );
    console.log(
      `${chalk.yellow("Currency:")} ${chalk.white(originalData.currency.name)} on ${chalk.white(
        originalData.currency.blockchain
      )} ${chalk.gray("(validated)")}`
    );
    console.log(
      `${chalk.yellow("Status:")} ${chalk.white(originalData.status)} ${chalk.gray(
        "(ready for processing)"
      )}`
    );
    console.log(
      `${chalk.yellow("API Environment:")} ${chalk.white(
        isProd ? "Production" : "Staging"
      )} ${chalk.gray(`(${isProd ? "api.hub.crunchdao.com" : "api.hub.crunchdao.io"})`)}`
    );

    console.log(`\n${chalk.yellow("Output File:")} ${chalk.cyan(outputPath)}`);

    console.log(`\n${chalk.blue.bold("Next Steps:")}`);
    console.log(`1. Review the generated file: ${chalk.cyan(path.basename(outputPath))}`);
    console.log(
      `2. Run payout command: ${chalk.cyan(`crunch-admin tournament payout -f "${outputPath}"`)}`
    );
    console.log(
      `3. Or check USDC accounts first: ${chalk.cyan(
        `crunch-admin tournament check-usdc-accounts -f "${outputPath}"`
      )}`
    );

    console.log(
      `\n${chalk.blue(
        "💡 Note:"
      )} Payouts will execute on Solana blockchain using the configured multisig vault.`
    );
    console.log(
      `${chalk.yellow(
        "⚠️  Warning:"
      )} Do not process the same payout multiple times to avoid double payments.`
    );
  }

  private generateMemoFromDetails(details: PayoutDetailDto[] | null): string {
    if (!details || details.length === 0) {
      return "";
    }

    if (details.length === 1) {
      // Single detail: "type: name"
      const detail = details[0];
      return `${detail.type}: ${detail.name}`;
    } else {
      // Multiple details: "type: name value, type: name value"
      return details
        .map((detail) => {
          const valueDecimal = parseFloat(detail.value);
          const formattedValue = valueDecimal.toFixed(6);
          return `${detail.type}: ${detail.name} ${formattedValue}`;
        })
        .join(", ");
    }
  }
}
