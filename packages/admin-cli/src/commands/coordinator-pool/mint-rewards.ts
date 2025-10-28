import { BaseCommand } from "@crunchdao/shared-cli";
import {
  getCoordinatorPoolConfig,
  getCoordinatorPoolConfigPDA,
  formatCrunch,
  parseCrunch,
} from "@crunchdao/sdk";
import { getAssociatedTokenAddressSync, getMint, createMintToInstruction } from "@solana/spl-token";
import { Transaction } from "@solana/web3.js";

export class MintRewardsCommand extends BaseCommand {
  async execute(amount: number): Promise<void> {
    try {
      // Safety check: only allow on devnet
      const endpoint = this.provider.connection.rpcEndpoint;

      if (
        !endpoint.includes("devnet") &&
        !endpoint.includes("localhost") &&
        !endpoint.includes("127.0.0.1")
      ) {
        throw new Error("⛔ Minting rewards is only allowed on devnet or localhost for safety");
      }

      const formattedAmount = formatCrunch(parseCrunch(amount));
      this.displayAction(`Minting ${formattedAmount} CRNCH tokens to reward custody (devnet only)`);

      // Get the coordinator pool config
      const configPDA = await getCoordinatorPoolConfigPDA(this.coordinatorPoolProgram);
      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);

      console.log(`Coordinator Pool Config: ${configPDA.toBase58()}`);
      console.log(`CRNCH Mint: ${config.crnchMint.toBase58()}`);

      // Derive the ATA for the coordinator pool config
      const rewardCustodyATA = getAssociatedTokenAddressSync(
        config.crnchMint,
        configPDA,
        true // allowOwnerOffCurve - PDA can be owner
      );

      console.log(`Reward Custody ATA: ${rewardCustodyATA.toBase58()}`);

      // Check if account exists
      const accountInfo = await this.provider.connection.getAccountInfo(rewardCustodyATA);

      if (!accountInfo) {
        throw new Error(
          "❌ Reward custody account does not exist. Run 'create-reward-custody' first."
        );
      }

      // Get mint info to determine decimals
      const mintInfo = await getMint(this.provider.connection, config.crnchMint);
      const amountWithDecimals = amount * Math.pow(10, mintInfo.decimals);

      console.log(`Minting ${formattedAmount} CRNCH (${amountWithDecimals} with decimals)...`);

      // Create mint instruction
      const mintIx = createMintToInstruction(
        config.crnchMint,
        rewardCustodyATA,
        this.provider.wallet.publicKey, // mint authority
        amountWithDecimals
      );

      // Send transaction using provider
      const transaction = new Transaction().add(mintIx);
      const signature = await this.provider.sendAndConfirm(transaction);

      this.displayActionComplete(`Minted ${formattedAmount} CRNCH: ${signature}`);
      console.log(`Transaction: ${signature}`);
    } catch (error) {
      console.error("❌ Error minting rewards:", error);
      throw error;
    }
  }
}
