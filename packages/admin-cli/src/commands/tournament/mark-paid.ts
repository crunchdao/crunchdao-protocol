import { EnhancedBaseCommand } from "@crunchdao/shared-cli/output";
import { log } from "@crunchdao/crunch-client";
import chalk from "chalk";
import { AdminConfigManager } from "../../config/admin-config-manager";

export class MarkPayoutPaidCommand extends EnhancedBaseCommand {
  async execute(
    payoutId: string,
    transactionHash: string,
    apiKey: string | undefined,
    isProd: boolean = false
  ): Promise<void> {
    try {
      this.displayAction("Marking tournament payout as PAID", `ID: ${payoutId}`);

      // Validate inputs
      if (!payoutId || !/^\d+$/.test(payoutId)) {
        throw new Error("Invalid payout ID. Must be a positive integer.");
      }

      if (!transactionHash || transactionHash.trim().length === 0) {
        throw new Error("Transaction hash is required to mark payout as PAID.");
      }

      // Try to get API key from config if not provided
      let finalApiKey = apiKey;
      if (!finalApiKey) {
        const adminConfig = new AdminConfigManager();
        finalApiKey = adminConfig.getApiKey();
      }

      if (!finalApiKey || finalApiKey.trim().length === 0) {
        throw new Error(
          "API key is required for authentication. Provide it as argument or set it with: crunch-admin config set apiKey <your-api-key>"
        );
      }

      // First, fetch the current payout to get competition info
      const currentPayout = await this.fetchPayoutFromAPI(payoutId, finalApiKey, isProd);

      if (!currentPayout.competition) {
        throw new Error("Payout does not have competition information required for patching");
      }

      // Check current status
      if (currentPayout.status.toUpperCase() === "PAID") {
        console.log(`${chalk.yellow("⚠️  Payout is already marked as PAID")}`);
        this.displayPayoutInfo(currentPayout, isProd);
        return;
      }

      // Patch the payout with transaction hash (this will set status to PAID)
      const updatedPayout = await this.patchPayoutWithTransaction(
        currentPayout,
        transactionHash,
        finalApiKey,
        isProd
      );

      this.displaySuccessMessage(updatedPayout, isProd);
    } catch (error) {
      log.error("Error marking payout as paid:", error);
      this.handleError(error);
    }
  }

  private async fetchPayoutFromAPI(
    payoutId: string,
    apiKey: string,
    isProd: boolean
  ): Promise<any> {
    const API_BASE_URL = isProd ? "https://api.hub.crunchdao.com" : "https://api.hub.crunchdao.io";

    const url = `${API_BASE_URL}/v5/payouts/${payoutId}`;

    try {
      log.info(`Fetching current payout data from: ${url} (${isProd ? "production" : "staging"})`);

      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `API-Key ${apiKey}`,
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

      const payoutData = await response.json();
      log.info(`Successfully fetched current payout data for ID ${payoutId}`);

      return payoutData;
    } catch (error) {
      if (error instanceof TypeError && error.message.includes("fetch")) {
        throw new Error(`Network error: Unable to connect to ${url}`);
      }
      throw error;
    }
  }

  private async patchPayoutWithTransaction(
    payout: any,
    transactionHash: string,
    apiKey: string,
    isProd: boolean
  ): Promise<any> {
    const API_BASE_URL = isProd ? "https://api.hub.crunchdao.com" : "https://api.hub.crunchdao.io";

    // Use the competition-specific PATCH endpoint
    const competitionName = payout.competition.name;
    const url = `${API_BASE_URL}/v1/competitions/${competitionName}/payouts/${payout.id}`;

    const patchData = {
      transactionHash: transactionHash,
    };

    try {
      log.info(`Patching payout status to PAID: ${url}`);

      const response = await fetch(url, {
        method: "PATCH",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
          Authorization: `API-Key ${apiKey}`,
        },
        body: JSON.stringify(patchData),
      });

      if (!response.ok) {
        if (response.status === 404) {
          throw new Error(`Competition '${competitionName}' or payout ${payout.id} not found`);
        } else if (response.status === 403) {
          throw new Error(
            `Access denied. You need competition administrator permissions to update payouts`
          );
        } else if (response.status === 400) {
          const errorText = await response.text();
          throw new Error(`Bad request: ${errorText}`);
        } else {
          throw new Error(`Failed to patch payout: ${response.status} ${response.statusText}`);
        }
      }

      const updatedPayout = await response.json();
      log.info(`Successfully marked payout ${payout.id} as PAID`);

      return updatedPayout;
    } catch (error) {
      if (error instanceof TypeError && error.message.includes("fetch")) {
        throw new Error(`Network error: Unable to connect to ${url}`);
      }
      throw error;
    }
  }

  private displayPayoutInfo(payout: any, isProd: boolean): void {
    console.log(`\n${chalk.blue.bold("Current Payout Information")}`);
    console.log(`${chalk.yellow("ID:")} ${chalk.white(payout.id)}`);
    console.log(
      `${chalk.yellow("Competition:")} ${chalk.white(payout.competition?.name || "N/A")}`
    );
    console.log(`${chalk.yellow("Date:")} ${chalk.white(payout.date)}`);
    console.log(`${chalk.yellow("Status:")} ${chalk.white(payout.status)}`);
    console.log(
      `${chalk.yellow("API Environment:")} ${chalk.white(isProd ? "Production" : "Staging")}`
    );
  }

  private displaySuccessMessage(payout: any, isProd: boolean): void {
    console.log(`\n${chalk.green.bold("✅ Payout status successfully updated to PAID!")}`);

    console.log(`\n${chalk.blue.bold("Updated Payout Information")}`);
    console.log(`${chalk.yellow("ID:")} ${chalk.white(payout.id)}`);
    console.log(
      `${chalk.yellow("Competition:")} ${chalk.white(payout.competition?.name || "N/A")}`
    );
    console.log(`${chalk.yellow("Display Name:")} ${chalk.white(payout.displayName || "N/A")}`);
    console.log(`${chalk.yellow("Date:")} ${chalk.white(payout.date)}`);
    console.log(
      `${chalk.yellow("Status:")} ${chalk.green.bold(payout.status)} ${chalk.gray("(updated)")}`
    );
    console.log(
      `${chalk.yellow("Total Value:")} ${chalk.white(payout.value)} ${chalk.gray(
        payout.currency?.name || ""
      )}`
    );
    console.log(`${chalk.yellow("Recipients:")} ${chalk.white(payout.recipients?.length || "0")}`);
    console.log(
      `${chalk.yellow("API Environment:")} ${chalk.white(isProd ? "Production" : "Staging")}`
    );

    if (payout.transactionHash) {
      console.log(`${chalk.yellow("Transaction Hash:")} ${chalk.gray(payout.transactionHash)}`);
    }

    console.log(
      `\n${chalk.blue(
        "💡 Note:"
      )} Payout is now marked as PAID with transaction hash and cannot be processed again.`
    );
    console.log(
      `${chalk.yellow(
        "⚠️  Warning:"
      )} Only provide valid transaction hashes from successfully completed blockchain payouts.`
    );
  }
}
