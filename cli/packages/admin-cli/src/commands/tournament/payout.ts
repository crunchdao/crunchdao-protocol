import { SystemProgram, TransactionInstruction, PublicKey, LAMPORTS_PER_SOL } from "@solana/web3.js";
import { EnhancedBaseCommand } from "../../../../../shared/output";
import log from "../../../../../../lib/utils/logging";
import * as fs from "fs";
import chalk from "chalk";
import { createTableWithoutBorders } from "../../../../../shared/utils/table-utils";
import { PROGRAM_IDS } from "../../../../../../lib/constants";

interface PayoutEntry {
  wallet: string;
  amount: number; // in lamports
  rank?: number;
  participant?: string;
}

interface PayoutFile {
  tournamentId: string;
  date: string;
  payouts: PayoutEntry[];
}

export class TournamentPayoutCommand extends EnhancedBaseCommand {
  async execute(filePath: string): Promise<void> {
    try {
      this.displayAction("Processing tournament payouts", filePath);

      // Assert multisig mode is required for tournament payouts
      if (!this.isMultisigMode()) {
        throw new Error("Tournament payouts require multisig mode. Please provide --multisig option.");
      }

      // Read and parse payout file
      const payoutData = this.parsePayoutFile(filePath);

      // Validate payout data
      this.validatePayoutData(payoutData);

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
      if (!fs.existsSync(filePath)) {
        throw new Error(`Payout file not found: ${filePath}`);
      }

      const fileContent = fs.readFileSync(filePath, 'utf8');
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
    if (!payoutData.tournamentId || typeof payoutData.tournamentId !== 'string') {
      throw new Error("Missing or invalid tournamentId");
    }

    if (!payoutData.date || typeof payoutData.date !== 'string') {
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
      if (!payout.wallet || typeof payout.wallet !== 'string') {
        throw new Error(`Invalid wallet address at index ${i}`);
      }

      try {
        new PublicKey(payout.wallet);
      } catch {
        throw new Error(`Invalid wallet address format at index ${i}: ${payout.wallet}`);
      }

      // Check for duplicate wallets
      if (walletsSeen.has(payout.wallet)) {
        throw new Error(`Duplicate wallet address: ${payout.wallet}`);
      }
      walletsSeen.add(payout.wallet);

      // Validate amount
      if (typeof payout.amount !== 'number' || payout.amount <= 0 || !Number.isInteger(payout.amount)) {
        throw new Error(`Invalid amount at index ${i}: must be a positive integer (lamports)`);
      }

      // Reasonable limit check (e.g., max 1000 SOL per payout)
      const maxLamports = 1000 * LAMPORTS_PER_SOL;
      if (payout.amount > maxLamports) {
        throw new Error(`Amount too large at index ${i}: ${payout.amount} lamports (max: ${maxLamports})`);
      }
    }
  }

  private displayPayoutSummary(payoutData: PayoutFile): void {
    console.log(`\n${chalk.blue.bold('Tournament Payout Summary')}`);

    const summaryTable = createTableWithoutBorders();

    const totalLamports = payoutData.payouts.reduce((sum, payout) => sum + payout.amount, 0);
    const totalSOL = totalLamports / LAMPORTS_PER_SOL;

    summaryTable.push(
      [chalk.yellow('Tournament ID:'), chalk.white(payoutData.tournamentId)],
      [chalk.yellow('Date:'), chalk.white(payoutData.date)],
      [chalk.yellow('Recipients:'), chalk.white(payoutData.payouts.length.toString())],
      [chalk.yellow('Total Amount:'), chalk.white(`${totalLamports.toLocaleString()} lamports (${totalSOL} SOL)`)]
    );

    console.log(summaryTable.toString());

    // Display individual payouts
    console.log(`\n${chalk.blue.bold('Individual Payouts')}`);
    const payoutTable = createTableWithoutBorders();

    payoutTable.push([
      chalk.cyan.bold('Rank'),
      chalk.cyan.bold('Participant'),
      chalk.cyan.bold('Wallet'),
      chalk.cyan.bold('Amount (SOL)'),
      chalk.cyan.bold('Amount (lamports)')
    ]);

    for (const payout of payoutData.payouts) {
      const solAmount = (payout.amount / LAMPORTS_PER_SOL).toFixed(9);
      payoutTable.push([
        chalk.white(payout.rank?.toString() || '-'),
        chalk.white(payout.participant || '-'),
        chalk.gray(payout.wallet.slice(0, 8) + '...'),
        chalk.white(solAmount),
        chalk.white(payout.amount.toLocaleString())
      ]);
    }

    console.log(payoutTable.toString());
  }

  private async confirmPayouts(payoutData: PayoutFile): Promise<void> {
    const totalLamports = payoutData.payouts.reduce((sum, payout) => sum + payout.amount, 0);
    const totalSOL = totalLamports / LAMPORTS_PER_SOL;

    console.log(`\n${chalk.yellow.bold('⚠️  CONFIRMATION REQUIRED')}`);
    console.log(`You are about to create a multisig batch proposal for:`);
    console.log(`${chalk.white.bold(payoutData.payouts.length)} payouts totaling ${chalk.white.bold(totalSOL + ' SOL')} (${chalk.gray(totalLamports.toLocaleString() + ' lamports')})`);
    console.log(`${chalk.blue('💡 Note:')} Each payout will be grouped with its memo in a separate transaction within the batch.`);

    // In a real implementation, you might want to add a confirmation prompt here
    // For now, we'll proceed automatically
    console.log(`${chalk.green('✓')} Proceeding with payout processing...\n`);
  }

  private async createGroupedPayoutInstructions(payoutData: PayoutFile): Promise<TransactionInstruction[][]> {
    const instructionGroups: TransactionInstruction[][] = [];
    const vaultPDA = this.multisigService!.getVaultPDA();

    for (const payout of payoutData.payouts) {
      // Create transfer instruction
      const transferIx = SystemProgram.transfer({
        fromPubkey: vaultPDA,
        toPubkey: new PublicKey(payout.wallet),
        lamports: payout.amount
      });

      // Create memo instruction
      const memoIx = new TransactionInstruction({
        keys: [],
        programId: PROGRAM_IDS.MEMO,
        data: Buffer.from(`Crunch Competition: ${payoutData.tournamentId}`, "utf8")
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
      console.log(`\n${chalk.blue.bold('Multisig Details')}`);
      const detailsTable = createTableWithoutBorders();

      detailsTable.push(
        [chalk.yellow('Address:'), this.multisigService!.getMultisigPDA().toBase58().slice(0, 8) + '...'],
        [chalk.yellow('Vault:'), this.multisigService!.getVaultPDA().toBase58().slice(0, 8) + '...'],
        [chalk.yellow('Proposer:'), this.provider.wallet.publicKey.toBase58().slice(0, 8) + '...'],
        [chalk.yellow('Threshold:'), chalk.white(`${multisigInfo.threshold}/${multisigInfo.members} signatures required`)],
        [chalk.yellow('Next Batch:'), chalk.white(`#${multisigInfo.transactionIndex + 1}`)]
      );

      console.log(detailsTable.toString());

      console.log(`\n${chalk.magenta("Creating batch with")} ${chalk.white.bold(groupedInstructions.length)} ${chalk.magenta("transaction(s)...")}`);

      // Actually propose the batch to the multisig
      const memo = `Tournament payouts: ${payoutData.tournamentId} (${payoutData.date})`;
      const batchResult = await this.multisigService!.proposeBatch(groupedInstructions, memo);

      // Success message with batch details
      console.log(`\n${chalk.green.bold('✅ Batch proposal created successfully!')}`);

      // Create batch results table
      const batchTable = createTableWithoutBorders();

      batchTable.push(
        [chalk.cyan.bold('Batch ID'), chalk.white.bold(`#${batchResult.batchIndex}`)],
        [chalk.cyan.bold('Transactions'), chalk.white.bold(`${batchResult.transactionsAdded}`)],
        [chalk.cyan.bold('Review URL'), chalk.blue.underline(batchResult.proposalUrl)],
        [chalk.yellow('Description:'), chalk.cyan(memo)],
        [chalk.cyan.bold('Status'), chalk.yellow('Awaiting Approvals')],
        [chalk.cyan.bold('Required'), chalk.white(`${multisigInfo.threshold} of ${multisigInfo.members} signatures`)]
      );

      console.log(`\n${batchTable.toString()}`);

      console.log(`\n${chalk.blue('💡 Next:')} ${chalk.white('Ask other multisig members to approve this batch proposal')}`);
      console.log(`${chalk.yellow('⚠️  Note:')} ${chalk.gray('All transactions execute independently after')} ${chalk.white.bold(multisigInfo.threshold)} ${chalk.gray('approvals')}`);

    } catch (error) {
      throw new Error(`Failed to propose batch to multisig: ${error}`);
    }
  }
}