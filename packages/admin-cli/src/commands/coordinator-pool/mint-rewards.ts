import { BaseCommand } from "@crunchdao/shared-cli";
import { getCoordinatorPoolConfig, getCoordinatorPoolConfigPDA } from "@crunchdao/sdk";
import { getAssociatedTokenAddressSync, mintTo, getMint } from "@solana/spl-token";
import { Keypair } from "@solana/web3.js";

export class MintRewardsCommand extends BaseCommand {
  async execute(amount: number): Promise<void> {
    try {
      // Safety check: only allow on devnet
      const cluster = await this.provider.connection.getClusterNodes();
      const endpoint = this.provider.connection.rpcEndpoint;

      if (!endpoint.includes("devnet") && !endpoint.includes("localhost") && !endpoint.includes("127.0.0.1")) {
        throw new Error("⛔ Minting rewards is only allowed on devnet or localhost for safety");
      }

      this.displayAction(`Minting ${amount} CRNCH tokens to reward custody (devnet only)`);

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
        throw new Error("❌ Reward custody account does not exist. Run 'create-reward-custody' first.");
      }

      // Get mint info to determine decimals
      const mintInfo = await getMint(this.provider.connection, config.crnchMint);
      const amountWithDecimals = amount * Math.pow(10, mintInfo.decimals);

      console.log(`Minting ${amount} CRNCH (${amountWithDecimals} with decimals)...`);

      // Mint authority must be the wallet's keypair
      if (!this.provider.wallet.payer) {
        throw new Error("Wallet payer not found");
      }

      const signature = await mintTo(
        this.provider.connection,
        this.provider.wallet.payer as Keypair,
        config.crnchMint,
        rewardCustodyATA,
        this.provider.wallet.publicKey, // mint authority
        amountWithDecimals
      );

      this.displayActionComplete(`Minted ${amount} CRNCH: ${signature}`);
      console.log(`Transaction: ${signature}`);

    } catch (error) {
      console.error("❌ Error minting rewards:", error);
      throw error;
    }
  }
}
