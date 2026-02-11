import * as readline from "readline";
import { TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";
import {
  CrunchServiceWithContext,
  CrunchAccountServiceWithContext,
  getCoordinatorConfig,
  getRewardVaultAuthorityAddress,
  formatMicroUsdcToUsdc,
} from "@crunchdao/sdk";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";

interface TokenAccountInfo {
  pubkey: PublicKey;
  amount: bigint;
  amountFormatted: string;
}

export class SweepTokenAccountsCommand extends EnhancedBaseCommand {
  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.coordinatorProgram,
    });
  }

  private getCrunchAccountService() {
    return CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });
  }

  async execute(crunchName: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunch = await crunchAccountService.getCrunch(crunchAddress);
      const config = await getCoordinatorConfig(this.coordinatorProgram);

      const rewardVaultAuthority = getRewardVaultAuthorityAddress(crunchAddress);

      const sourceAccounts = await this.findSourceAccounts(
        rewardVaultAuthority,
        crunch.rewardVault,
        config.usdcMint
      );

      if (sourceAccounts.length === 0) {
        this.success("No source accounts found to recover", {
          crunchName,
          rewardVaultAuthority: rewardVaultAuthority.toBase58(),
          destinationVault: crunch.rewardVault.toBase58(),
        });
        return;
      }

      const totalRecovered = sourceAccounts.reduce((sum, acc) => sum + acc.amount, BigInt(0));
      const totalRecoveredFormatted = formatMicroUsdcToUsdc(Number(totalRecovered));

      this.output({
        message: "Found token accounts to recover",
        crunchName,
        rewardVaultAuthority: rewardVaultAuthority.toBase58(),
        destinationVault: crunch.rewardVault.toBase58(),
        sourceAccountsCount: sourceAccounts.length,
        sourceAccounts: sourceAccounts.map((acc) => ({
          address: acc.pubkey.toBase58(),
          balance: acc.amountFormatted,
        })),
        totalToRecover: totalRecoveredFormatted,
      });

      const confirmed = await this.confirm("Proceed with sweep?");
      if (!confirmed) {
        this.warn("Sweep cancelled by user");
        return;
      }

      const crunchService = this.getCrunchService();

      for (const sourceAccount of sourceAccounts) {
        await this.executeOrProposeInstructions(async () => {
          return [
            await crunchService.sweepTokenAccountsInstruction(crunchName, this.getSigner(), [
              sourceAccount.pubkey,
            ]),
          ];
        }, `Recover ${sourceAccount.amountFormatted} USDC from ${sourceAccount.pubkey.toBase58()}`);
      }

      if (!this.isMultisigMode()) {
        this.success("Tokens recovered successfully", {
          crunchName,
          rewardVaultAuthority: rewardVaultAuthority.toBase58(),
          destinationVault: crunch.rewardVault.toBase58(),
          recoveredAccounts: sourceAccounts.length,
          totalRecovered: totalRecoveredFormatted,
        });
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }

  private async confirm(message: string): Promise<boolean> {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
      rl.question(`${message} [y/N] `, (answer) => {
        rl.close();
        resolve(answer.trim().toLowerCase() === "y");
      });
    });
  }

  private async findSourceAccounts(
    rewardVaultAuthority: PublicKey,
    rewardVault: PublicKey,
    mint: PublicKey
  ): Promise<TokenAccountInfo[]> {
    const tokenAccounts = await this.provider.connection.getProgramAccounts(TOKEN_PROGRAM_ID, {
      filters: [
        { dataSize: 165 },
        {
          memcmp: {
            offset: 32,
            bytes: rewardVaultAuthority.toBase58(),
          },
        },
      ],
    });

    const validAccounts: TokenAccountInfo[] = [];

    for (const { pubkey, account } of tokenAccounts) {
      if (pubkey.equals(rewardVault)) {
        continue;
      }

      const data = account.data;
      const accountMint = new PublicKey(data.slice(0, 32));
      const amount = data.readBigUInt64LE(64);

      if (accountMint.equals(mint) && amount > 0) {
        validAccounts.push({
          pubkey,
          amount,
          amountFormatted: formatMicroUsdcToUsdc(Number(amount)),
        });
      }
    }

    return validAccounts;
  }
}
