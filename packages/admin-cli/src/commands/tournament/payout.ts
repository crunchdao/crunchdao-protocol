import { TransactionInstruction, PublicKey, Transaction } from "@solana/web3.js";
import {
  createTransferCheckedInstruction,
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
} from "@solana/spl-token";
import { PROGRAM_IDS, TOKEN_DECIMALS } from "@crunchdao/crunch-client";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli/output";
import { log } from "@crunchdao/crunch-client";
import * as fs from "fs";
import chalk from "chalk";
import { createTableWithoutBorders } from "@crunchdao/shared-cli/utils/table-utils";

interface PayoutEntry {
  wallet: string;
  amount: number; // in USDC base units (6 decimals)
  rank?: number;
  participant?: string; // user login
  memo?: string; // Memo from payout details
}

interface PayoutFile {
  tournamentId: string;
  date: string;
  environment?: "prod" | "test"; // API environment used to fetch the data
  payouts: PayoutEntry[];
}

export class TournamentPayoutCommand extends EnhancedBaseCommand {
  async execute(filePath: string): Promise<void> {
    try {
      this.displayAction("Processing tournament payouts", filePath);

      // Assert multisig mode is required for tournament payouts
      if (!this.isMultisigMode()) {
        throw new Error(
          "Tournament payouts require multisig mode. Please provide --multisig option."
        );
      }

      // Read and parse payout file
      const payoutData = this.parsePayoutFile(filePath);

      // Validate payout data
      this.validatePayoutData(payoutData);

      // Check for test data on mainnet safety
      this.validateEnvironmentSafety(payoutData);

      // Display payout summary
      this.displayPayoutSummary(payoutData);

      // Confirm with user
      await this.confirmPayouts(payoutData);

      // Create grouped instructions and propose as batch
      const groupedInstructions = await this.createGroupedPayoutInstructions(payoutData);
      await this.proposeGroupedInstructions(groupedInstructions, payoutData);

      this.displayActionComplete("Tournament payouts", this.isMultisigMode());
    } catch (error) {
      log.error("Error processing tournament payouts:", error);
      this.handleError(error);
    }
  }

  private parsePayoutFile(filePath: string): PayoutFile {
    try {
      // Basic path validation to prevent directory traversal
      if (filePath.includes("..") || filePath.includes("~")) {
        throw new Error("Invalid file path: Path traversal not allowed");
      }

      if (!fs.existsSync(filePath)) {
        throw new Error("Payout file not found");
      }

      const fileContent = fs.readFileSync(filePath, "utf8");
      const payoutData = JSON.parse(fileContent) as PayoutFile;

      return payoutData;
    } catch (error) {
      if (error instanceof SyntaxError) {
        throw new Error(`Invalid JSON in payout file: ${error.message}`);
      }
      throw error;
    }
  }

  private validatePayoutData(payoutData: PayoutFile): void {
    // Validate required fields
    if (!payoutData.tournamentId || typeof payoutData.tournamentId !== "string") {
      throw new Error("Missing or invalid tournamentId");
    }

    if (!payoutData.date || typeof payoutData.date !== "string") {
      throw new Error("Missing or invalid date");
    }

    // Validate date format (YYYY-MM-DD)
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    if (!dateRegex.test(payoutData.date)) {
      throw new Error("Date must be in YYYY-MM-DD format");
    }

    if (!payoutData.payouts || !Array.isArray(payoutData.payouts)) {
      throw new Error("Missing or invalid payouts array");
    }

    if (payoutData.payouts.length === 0) {
      throw new Error("Payouts array cannot be empty");
    }

    // Validate each payout entry
    const walletsSeen = new Set<string>();

    for (let i = 0; i < payoutData.payouts.length; i++) {
      const payout = payoutData.payouts[i];

      // Validate wallet address
      if (!payout.wallet || typeof payout.wallet !== "string") {
        throw new Error(`Invalid wallet address at index ${i}`);
      }

      try {
        new PublicKey(payout.wallet);
      } catch {
        throw new Error(`Invalid wallet address format at index ${i}`);
      }

      // Check for duplicate wallets
      if (walletsSeen.has(payout.wallet)) {
        throw new Error(`Duplicate wallet address: ${payout.wallet}`);
      }
      walletsSeen.add(payout.wallet);

      // Validate amount
      if (
        typeof payout.amount !== "number" ||
        payout.amount <= 0 ||
        !Number.isInteger(payout.amount)
      ) {
        throw new Error(
          `Invalid amount at index ${i}: must be a positive integer (USDC base units)`
        );
      }
    }
  }

  private validateEnvironmentSafety(payoutData: PayoutFile): void {
    // Check if this is test data being executed on mainnet
    if (payoutData.environment === "test" && this.network === "mainnet-beta") {
      throw new Error(
        `❌ SAFETY CHECK FAILED: Cannot execute TEST environment payout data on MAINNET.\n` +
          `   Payout file environment: ${payoutData.environment}\n` +
          `   Current network: ${this.network}\n` +
          `   \n` +
          `   This payout data was fetched from staging API (api.hub.crunchdao.io) and should only be\n` +
          `   executed on devnet/testnet networks. To execute production payouts on mainnet,\n` +
          `   use --prod flag when fetching: crunch-admin tournament fetch-payout <id> --prod`
      );
    }

    // Log environment info for awareness
    if (payoutData.environment) {
      log.info(`Payout environment: ${payoutData.environment}, Network: ${this.network}`);
    }
  }

  private displayPayoutSummary(payoutData: PayoutFile): void {
    console.log(`\n${chalk.blue.bold("Tournament Payout Summary")}`);

    const summaryTable = createTableWithoutBorders();

    const totalBaseUnits = payoutData.payouts.reduce((sum, payout) => sum + payout.amount, 0);
    const totalUSDC = totalBaseUnits / Math.pow(10, TOKEN_DECIMALS.USDC);

    summaryTable.push(
      [chalk.yellow("Tournament ID:"), chalk.white(payoutData.tournamentId)],
      [chalk.yellow("Date:"), chalk.white(payoutData.date)],
      [chalk.yellow("Environment:"), chalk.white(payoutData.environment || "unknown")],
      [chalk.yellow("Recipients:"), chalk.white(payoutData.payouts.length.toString())],
      [
        chalk.yellow("Total Amount:"),
        chalk.white(`${totalBaseUnits.toLocaleString()} base units (${totalUSDC} USDC)`),
      ]
    );

    console.log(summaryTable.toString());

    // Display individual payouts
    console.log(`\n${chalk.blue.bold("Individual Payouts")}`);
    const payoutTable = createTableWithoutBorders();

    payoutTable.push([
      chalk.cyan.bold("Rank"),
      chalk.cyan.bold("User Login"),
      chalk.cyan.bold("Wallet"),
      chalk.cyan.bold("Amount (USDC)"),
      chalk.cyan.bold("Amount (base units)"),
      chalk.cyan.bold("Memo"),
    ]);

    for (const payout of payoutData.payouts) {
      const usdcAmount = (payout.amount / Math.pow(10, TOKEN_DECIMALS.USDC)).toFixed(6);
      payoutTable.push([
        chalk.white(payout.rank?.toString() || "-"),
        chalk.white(payout.participant || "-"),
        chalk.gray(payout.wallet.slice(0, 8) + "..."),
        chalk.white(usdcAmount),
        chalk.white(payout.amount.toLocaleString()),
        chalk.gray(
          payout.memo ? payout.memo.slice(0, 30) + (payout.memo.length > 30 ? "..." : "") : "-"
        ),
      ]);
    }

    console.log(payoutTable.toString());
  }

  private async confirmPayouts(payoutData: PayoutFile): Promise<void> {
    const totalBaseUnits = payoutData.payouts.reduce((sum, payout) => sum + payout.amount, 0);
    const totalUSDC = totalBaseUnits / Math.pow(10, TOKEN_DECIMALS.USDC);

    console.log(`\n${chalk.yellow.bold("⚠️  CONFIRMATION REQUIRED")}`);
    console.log(`You are about to create a multisig batch proposal for:`);
    console.log(
      `${chalk.white.bold(payoutData.payouts.length)} payouts totaling ${chalk.white.bold(
        totalUSDC + " USDC"
      )} (${chalk.gray(totalBaseUnits.toLocaleString() + " base units")})`
    );
    console.log(
      `${chalk.blue(
        "💡 Note:"
      )} Each payout will be grouped with its memo in a separate transaction within the batch.`
    );

    console.log(`${chalk.green("✓")} Proceeding with payout processing...\n`);
  }

  private async createGroupedPayoutInstructions(
    payoutData: PayoutFile
  ): Promise<TransactionInstruction[][]> {
    const instructionGroups: TransactionInstruction[][] = [];
    const vaultPDA = this.multisigService!.getVaultPDA();

    // Get network-specific USDC mint
    const usdcMint = this.networkConstants.USDC_TOKEN;

    for (const payout of payoutData.payouts) {
      const recipientWallet = new PublicKey(payout.wallet);

      // Get vault USDC token account (source)
      const vaultUsdcAccount = await getAssociatedTokenAddress(
        usdcMint,
        vaultPDA,
        true // allowOwnerOffCurve
      );

      // Get recipient USDC token account (destination)
      const recipientUsdcAccount = await getAssociatedTokenAddress(usdcMint, recipientWallet);

      // Create USDC transfer instruction
      const transferIx = createTransferCheckedInstruction(
        vaultUsdcAccount, // source
        usdcMint, // mint
        recipientUsdcAccount, // destination
        vaultPDA, // owner of source account
        payout.amount, // amount in USDC base units
        TOKEN_DECIMALS.USDC // decimals
      );

      // Create memo instruction with payout-specific details
      let memoText = payout.memo
        ? `Crunch Competition: ${payoutData.tournamentId} - ${payout.memo}`
        : `Crunch Competition: ${payoutData.tournamentId}`;

      // Cap memo at 500 characters maximum
      if (memoText.length > 500) {
        memoText = memoText.slice(0, 497) + "...";
      }

      const memoIx = new TransactionInstruction({
        keys: [],
        programId: PROGRAM_IDS.MEMO,
        data: Buffer.from(memoText, "utf8"),
      });

      // Group transfer and memo together in one transaction
      instructionGroups.push([transferIx, memoIx]);
    }

    return instructionGroups;
  }

  private async proposeGroupedInstructions(
    groupedInstructions: TransactionInstruction[][],
    payoutData: PayoutFile
  ): Promise<void> {
    try {
      console.log(`${chalk.yellow.bold("Preparing multisig batch proposal")}`);

      // Get multisig info first
      const multisigInfo = await this.multisigService!.getMultisigInfo();

      // Create multisig details table
      console.log(`\n${chalk.blue.bold("Multisig Details")}`);
      const detailsTable = createTableWithoutBorders();

      detailsTable.push(
        [
          chalk.yellow("Address:"),
          this.multisigService!.getMultisigPDA().toBase58().slice(0, 8) + "...",
        ],
        [
          chalk.yellow("Vault:"),
          this.multisigService!.getVaultPDA().toBase58().slice(0, 8) + "...",
        ],
        [chalk.yellow("Proposer:"), this.provider.wallet.publicKey.toBase58().slice(0, 8) + "..."],
        [
          chalk.yellow("Threshold:"),
          chalk.white(`${multisigInfo.threshold}/${multisigInfo.members} signatures required`),
        ],
        [chalk.yellow("Next Batch:"), chalk.white(`#${multisigInfo.transactionIndex + 1}`)]
      );

      console.log(detailsTable.toString());

      console.log(
        `\n${chalk.magenta("Creating batch with")} ${chalk.white.bold(
          groupedInstructions.length
        )} ${chalk.magenta("transaction(s)...")}`
      );

      // Actually propose the batch to the multisig
      const memo = `Tournament payouts: ${payoutData.tournamentId} (${payoutData.date})`;
      const batchResult = await this.multisigService!.proposeBatch(groupedInstructions, memo);

      // Success message with batch details
      console.log(`\n${chalk.green.bold("✅ Batch proposal created successfully!")}`);

      // Create batch results table
      const batchTable = createTableWithoutBorders();

      batchTable.push(
        [chalk.cyan.bold("Batch ID"), chalk.white.bold(`#${batchResult.batchIndex}`)],
        [chalk.cyan.bold("Transactions"), chalk.white.bold(`${batchResult.transactionsAdded}`)],
        [chalk.cyan.bold("Review URL"), chalk.blue.underline(batchResult.proposalUrl)],
        [chalk.cyan.bold("Proposal Signature"), chalk.gray(batchResult.signature)],
        [chalk.yellow("Description:"), chalk.cyan(memo)],
        [chalk.cyan.bold("Status"), chalk.yellow("Awaiting Approvals")],
        [
          chalk.cyan.bold("Required"),
          chalk.white(`${multisigInfo.threshold} of ${multisigInfo.members} signatures`),
        ]
      );

      console.log(`\n${batchTable.toString()}`);

      console.log(
        `\n${chalk.blue("💡 Next:")} ${chalk.white(
          "Ask other multisig members to approve this batch proposal"
        )}`
      );
      console.log(
        `${chalk.yellow("⚠️  Note:")} ${chalk.gray(
          "All transactions execute independently after"
        )} ${chalk.white.bold(multisigInfo.threshold)} ${chalk.gray("approvals")}`
      );
    } catch (error) {
      throw new Error(`Failed to propose batch to multisig: ${error}`);
    }
  }

  /**
   * Check if all wallets in the payout file have USDC Associated Token Accounts
   * and optionally create them if they don't exist
   */
  async checkUsdcAccounts(filePath: string, createMissing: boolean = false): Promise<void> {
    try {
      this.displayAction("Checking USDC Associated Token Accounts", filePath);

      // Read and parse payout file
      const payoutData = this.parsePayoutFile(filePath);

      // Validate payout data
      this.validatePayoutData(payoutData);

      // Check for test data on mainnet safety
      this.validateEnvironmentSafety(payoutData);

      // Get network-specific USDC mint
      const usdcMint = this.networkConstants.USDC_TOKEN;

      console.log(`\n${chalk.blue.bold("USDC Account Check")}`);
      console.log(`Network: ${chalk.cyan(this.network)}`);
      console.log(`USDC Mint: ${chalk.gray(usdcMint.toBase58())}`);
      console.log(`Checking ${chalk.white.bold(payoutData.payouts.length)} wallet(s)...`);

      const results: Array<{
        wallet: string;
        participant?: string;
        rank?: number;
        hasAccount: boolean;
        accountAddress?: string;
        error?: string;
      }> = [];

      for (const payout of payoutData.payouts) {
        try {
          const walletPubkey = new PublicKey(payout.wallet);

          if (createMissing) {
            // Get or create the ATA manually using SPL token functions
            const ataAddress = await getAssociatedTokenAddress(usdcMint, walletPubkey);

            let account: { address: PublicKey };
            try {
              const connection = this.provider.connection;
              const accountInfo = await connection.getAccountInfo(ataAddress);

              if (!accountInfo) {
                // Create ATA instruction
                const createAtaIx = createAssociatedTokenAccountInstruction(
                  this.provider.wallet.publicKey,
                  ataAddress,
                  walletPubkey,
                  usdcMint
                );

                const transaction = new Transaction().add(createAtaIx);
                const blockhash = await connection.getLatestBlockhash();
                transaction.recentBlockhash = blockhash.blockhash;
                transaction.feePayer = this.provider.wallet.publicKey;

                const signed = await this.provider.wallet.signTransaction(transaction);
                const signature = await connection.sendRawTransaction(signed.serialize());
                await connection.confirmTransaction(
                  {
                    signature,
                    blockhash: blockhash.blockhash,
                    lastValidBlockHeight: blockhash.lastValidBlockHeight,
                  },
                  "confirmed"
                );

                console.log(
                  `Created USDC ATA for ${payout.wallet.slice(0, 8)}... (${chalk.gray(
                    ataAddress.toBase58().slice(0, 8)
                  )}...)`
                );
              }

              account = { address: ataAddress };
            } catch (error) {
              throw new Error(`Failed to create/get ATA: ${error}`);
            }

            results.push({
              wallet: payout.wallet,
              participant: payout.participant,
              rank: payout.rank,
              hasAccount: true,
              accountAddress: account.address.toBase58(),
            });
          } else {
            // Just check if the ATA exists
            const ataAddress = await getAssociatedTokenAddress(usdcMint, walletPubkey);

            try {
              const connection = this.provider.connection;
              const accountInfo = await connection.getAccountInfo(ataAddress);

              results.push({
                wallet: payout.wallet,
                participant: payout.participant,
                rank: payout.rank,
                hasAccount: accountInfo !== null,
                accountAddress: ataAddress.toBase58(),
              });
            } catch (error) {
              results.push({
                wallet: payout.wallet,
                participant: payout.participant,
                rank: payout.rank,
                hasAccount: false,
                error: error instanceof Error ? error.message : String(error),
              });
            }
          }
        } catch (error) {
          results.push({
            wallet: payout.wallet,
            participant: payout.participant,
            rank: payout.rank,
            hasAccount: false,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      // Display results
      this.displayUsdcAccountResults(results, createMissing);

      const missingAccounts = results.filter((r) => !r.hasAccount);
      if (missingAccounts.length > 0 && !createMissing) {
        console.log(`\n${chalk.yellow.bold("⚠️  Missing Accounts Found")}`);
        console.log(
          `${chalk.white(
            missingAccounts.length
          )} wallet(s) don't have USDC Associated Token Accounts`
        );
        console.log(`Run with ${chalk.cyan("--create")} flag to create them automatically`);
        throw new Error(
          `${missingAccounts.length} wallet(s) missing USDC Associated Token Accounts`
        );
      }

      if (createMissing && results.some((r) => r.hasAccount)) {
        console.log(`\n${chalk.green.bold("✅ All USDC Associated Token Accounts ready")}`);
      }

      this.displayActionComplete("USDC account check", false);
    } catch (error) {
      log.error("Error checking USDC accounts:", error);
      this.handleError(error);
    }
  }

  private displayUsdcAccountResults(
    results: Array<{
      wallet: string;
      participant?: string;
      rank?: number;
      hasAccount: boolean;
      accountAddress?: string;
      error?: string;
    }>,
    createdAccounts: boolean
  ): void {
    console.log(`\n${chalk.blue.bold("Account Status")}`);
    const statusTable = createTableWithoutBorders();

    statusTable.push([
      chalk.cyan.bold("Rank"),
      chalk.cyan.bold("User Login"),
      chalk.cyan.bold("Wallet"),
      chalk.cyan.bold("Status"),
      chalk.cyan.bold("USDC Account"),
    ]);

    for (const result of results) {
      const status = result.hasAccount
        ? createdAccounts
          ? chalk.green("✓ Ready")
          : chalk.green("✓ Exists")
        : chalk.red("✗ Missing");

      const accountInfo =
        result.hasAccount && result.accountAddress
          ? chalk.gray(result.accountAddress.slice(0, 8) + "...")
          : result.error
          ? chalk.red("Error")
          : chalk.gray("-");

      statusTable.push([
        chalk.white(result.rank?.toString() || "-"),
        chalk.white(result.participant || "-"),
        chalk.gray(result.wallet.slice(0, 8) + "..."),
        status,
        accountInfo,
      ]);

      if (result.error) {
        console.log(`${chalk.red("Error for")} ${result.wallet}: ${chalk.gray(result.error)}`);
      }
    }

    console.log(statusTable.toString());

    // Summary
    const totalChecked = results.length;
    const hasAccount = results.filter((r) => r.hasAccount).length;
    const missing = totalChecked - hasAccount;

    console.log(`\n${chalk.blue.bold("Summary")}`);
    const summaryTable = createTableWithoutBorders();

    summaryTable.push(
      [chalk.yellow("Total Wallets:"), chalk.white(totalChecked.toString())],
      [chalk.yellow("With USDC Account:"), chalk.green(hasAccount.toString())],
      [
        chalk.yellow("Missing USDC Account:"),
        missing > 0 ? chalk.red(missing.toString()) : chalk.green("0"),
      ]
    );

    console.log(summaryTable.toString());
  }
}
