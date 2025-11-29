import { Transaction } from "@solana/web3.js";
import {
  getAssociatedTokenAddress,
  createAssociatedTokenAccountInstruction,
} from "@solana/spl-token";
import { log, CrunchAccountServiceWithContext, CrunchServiceWithContext } from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTableWithoutBorders,
  readPrizeJsonFile,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";
import chalk from "chalk";

interface CruncherAtaResult {
  cruncherAddress: string;
  cruncherWallet: string;
  cruncherName: string;
  cruncherIndex: number;
  prizeAmount: number;
  hasAccount: boolean;
  accountAddress?: string;
  error?: string;
}

export class CheckPrizeAtasCommand extends EnhancedBaseCommand {
  async execute(
    crunchName: string,
    prizeFileName: string,
    createMissing: boolean = false
  ): Promise<void> {
    try {
      this.displayAction("Checking USDC ATAs for prize file", prizeFileName);

      // Create service instances
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });
      const crunchService = CrunchServiceWithContext({
        program: this.coordinatorProgram,
      });

      // Get crunch and config
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const config = await crunchAccountService.getCoordinatorConfig();
      const usdcMint = config.usdcMint;

      console.log(`\n${chalk.blue.bold("Prize File USDC ATA Check")}`);
      console.log(`Network: ${chalk.cyan(this.network)}`);
      console.log(`Crunch: ${chalk.white(crunchName)} (${chalk.gray(crunchAddress.toBase58())})`);
      console.log(`Prize File: ${chalk.white(prizeFileName)}`);
      console.log(`USDC Mint: ${chalk.gray(usdcMint.toBase58())}`);

      // Read and validate prize file
      let prizes;
      try {
        prizes = readPrizeJsonFile(prizeFileName);
      } catch (error) {
        throw new Error(
          `Failed to read prize file: ${error instanceof Error ? error.message : String(error)}`
        );
      }

      if (prizes.length === 0) {
        console.log(`\n${chalk.yellow("No prizes found in file")}`);
        this.displayActionComplete("USDC ATA check", false);
        return;
      }

      console.log(`\nProcessing ${chalk.white.bold(prizes.length)} prize(s)...`);

      // Prepare prizes - this maps models to crunchers
      let preparedPrizes;
      try {
        preparedPrizes = await crunchService.checkpointPreparePrizes(crunchName, prizes);
      } catch (error) {
        throw new Error(
          `Failed to prepare prizes: ${error instanceof Error ? error.message : String(error)}`
        );
      }

      if (preparedPrizes.length === 0) {
        console.log(`\n${chalk.yellow("No prepared prizes found")}`);
        this.displayActionComplete("USDC ATA check", false);
        return;
      }

      console.log(
        `Found ${chalk.white.bold(preparedPrizes.length)} unique cruncher(s) to receive prizes\n`
      );

      // Check/create ATAs for each cruncher wallet
      const results: CruncherAtaResult[] = [];

      for (const preparedPrize of preparedPrizes) {
        try {
          // Fetch the cruncher account to get the wallet address
          const cruncherAccount = await this.coordinatorProgram.account.cruncher.fetch(
            preparedPrize.cruncherAddress
          );
          const cruncherWallet = cruncherAccount.wallet;

          const ataAddress = await getAssociatedTokenAddress(usdcMint, cruncherWallet);

          if (createMissing) {
            // Check if ATA exists, create if it doesn't
            const connection = this.provider.connection;
            const accountInfo = await connection.getAccountInfo(ataAddress);

            if (!accountInfo) {
              // Create ATA instruction
              const createAtaIx = createAssociatedTokenAccountInstruction(
                this.provider.wallet.publicKey, // payer
                ataAddress, // ATA address
                cruncherWallet, // owner
                usdcMint // mint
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
                `${chalk.green("✓")} Created USDC ATA for ${
                  preparedPrize.cruncherName
                } (${chalk.gray(preparedPrize.cruncherAddress.toBase58().slice(0, 8))}...)`
              );
            }

            results.push({
              cruncherAddress: preparedPrize.cruncherAddress.toBase58(),
              cruncherWallet: cruncherWallet.toBase58(),
              cruncherName: preparedPrize.cruncherName,
              cruncherIndex: preparedPrize.cruncherIndex,
              prizeAmount: preparedPrize.prize,
              hasAccount: true,
              accountAddress: ataAddress.toBase58(),
            });
          } else {
            // Just check if ATA exists
            const connection = this.provider.connection;
            const accountInfo = await connection.getAccountInfo(ataAddress);

            results.push({
              cruncherAddress: preparedPrize.cruncherAddress.toBase58(),
              cruncherWallet: cruncherWallet.toBase58(),
              cruncherName: preparedPrize.cruncherName,
              cruncherIndex: preparedPrize.cruncherIndex,
              prizeAmount: preparedPrize.prize,
              hasAccount: accountInfo !== null,
              accountAddress: ataAddress.toBase58(),
            });
          }
        } catch (error) {
          results.push({
            cruncherAddress: preparedPrize.cruncherAddress.toBase58(),
            cruncherWallet: "Error fetching wallet",
            cruncherName: preparedPrize.cruncherName,
            cruncherIndex: preparedPrize.cruncherIndex,
            prizeAmount: preparedPrize.prize,
            hasAccount: false,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }

      // Display results
      this.displayAtaResults(results, createMissing);

      const missingAccounts = results.filter((r) => !r.hasAccount);
      if (missingAccounts.length > 0 && !createMissing) {
        console.log(`\n${chalk.yellow.bold("⚠️  Missing Accounts Found")}`);
        console.log(
          `${chalk.white(
            missingAccounts.length
          )} cruncher wallet(s) don't have USDC Associated Token Accounts`
        );
        console.log(`Run with ${chalk.cyan("--create")} flag to create them automatically`);
        throw new Error(
          `${missingAccounts.length} cruncher wallet(s) missing USDC Associated Token Accounts`
        );
      }

      if (createMissing && results.some((r) => r.hasAccount)) {
        console.log(
          `\n${chalk.green.bold("✅ All cruncher USDC Associated Token Accounts ready")}`
        );
      }

      this.displayActionComplete("USDC ATA check", false);
    } catch (error) {
      log.error("Error checking prize file USDC ATAs:", error);
      this.handleError(error);
    }
  }

  private displayAtaResults(results: CruncherAtaResult[], createdAccounts: boolean): void {
    console.log(`\n${chalk.blue.bold("Account Status")}`);
    const statusTable = createTableWithoutBorders();

    statusTable.push([
      chalk.cyan.bold("Index"),
      chalk.cyan.bold("Name"),
      chalk.cyan.bold("Wallet"),
      chalk.cyan.bold("Prize (USDC)"),
      chalk.cyan.bold("Status"),
      chalk.cyan.bold("USDC ATA"),
    ]);

    for (const result of results) {
      const status = result.hasAccount
        ? createdAccounts
          ? chalk.green("✓ Ready")
          : chalk.green("✓ Exists")
        : chalk.red("✗ Missing");

      const ataInfo =
        result.hasAccount && result.accountAddress
          ? formatAddressWithLink(result.accountAddress, this.network)
          : result.error
          ? chalk.red("Error")
          : chalk.gray("-");

      const prizeFormatted = (result.prizeAmount / 1_000_000).toFixed(2);

      statusTable.push([
        chalk.white(result.cruncherIndex.toString()),
        chalk.white(result.cruncherName || "Unknown"),
        formatAddressWithLink(result.cruncherWallet, this.network),
        chalk.green(prizeFormatted),
        status,
        ataInfo,
      ]);

      if (result.error) {
        console.log(
          `${chalk.red("Error for")} ${result.cruncherWallet}: ${chalk.gray(result.error)}`
        );
      }
    }

    console.log(statusTable.toString());

    // Summary
    const totalChecked = results.length;
    const hasAccount = results.filter((r) => r.hasAccount).length;
    const missing = totalChecked - hasAccount;
    const totalPrize = results.reduce((sum, r) => sum + r.prizeAmount, 0);

    console.log(`\n${chalk.blue.bold("Summary")}`);
    const summaryTable = createTableWithoutBorders();

    summaryTable.push(
      [chalk.yellow("Total Crunchers:"), chalk.white(totalChecked.toString())],
      [
        chalk.yellow("Total Prize Amount:"),
        chalk.green(`${(totalPrize / 1_000_000).toFixed(2)} USDC`),
      ],
      [chalk.yellow("With USDC ATA:"), chalk.green(hasAccount.toString())],
      [
        chalk.yellow("Missing USDC ATA:"),
        missing > 0 ? chalk.red(missing.toString()) : chalk.green("0"),
      ]
    );

    console.log(summaryTable.toString());
  }
}
