import { BaseCommand } from "@crunchdao/shared-cli";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  getAssociatedTokenAddressSync,
  getMint,
  createMintToInstruction,
  createAssociatedTokenAccountInstruction,
  getAccount,
} from "@solana/spl-token";
import { formatCrunch, parseCrunch } from "@crunchdao/sdk";

export class AirdropCommand extends BaseCommand {
  async execute(recipientAddress: string, amount: number): Promise<void> {
    try {
      // Safety check: only allow on devnet and localhost
      const endpoint = this.provider.connection.rpcEndpoint;

      if (
        !endpoint.includes("devnet") &&
        !endpoint.includes("localhost") &&
        !endpoint.includes("127.0.0.1")
      ) {
        throw new Error("⛔ Airdrop is only allowed on devnet or localhost for safety");
      }

      const recipientPubkey = new PublicKey(recipientAddress);
      const mint = this.networkConstants.CRNCH_TOKEN;
      const formattedAmount = formatCrunch(parseCrunch(amount));

      this.displayAction(`Airdropping ${formattedAmount} CRNCH tokens to ${recipientAddress}`);

      console.log(`Network: ${this.network}`);
      console.log(`CRNCH Mint: ${mint.toBase58()}`);
      console.log(`Recipient: ${recipientPubkey.toBase58()}`);

      // Get mint info to determine decimals
      const mintInfo = await getMint(this.provider.connection, mint);
      const amountWithDecimals = amount * Math.pow(10, mintInfo.decimals);

      console.log(`Amount: ${formattedAmount} CRNCH (${amountWithDecimals} with decimals)`);

      // Derive the ATA for the recipient
      const recipientATA = getAssociatedTokenAddressSync(mint, recipientPubkey, false);

      console.log(`Recipient ATA: ${recipientATA.toBase58()}`);

      // Check if recipient ATA exists
      const transaction = new Transaction();

      try {
        await getAccount(this.provider.connection, recipientATA);
        console.log("✅ Recipient ATA already exists");
      } catch (error) {
        console.log("Creating recipient ATA...");
        // Create ATA if it doesn't exist
        const createATAIx = createAssociatedTokenAccountInstruction(
          this.provider.wallet.publicKey, // payer
          recipientATA, // ata
          recipientPubkey, // owner
          mint // mint
        );
        transaction.add(createATAIx);
      }

      // Create mint instruction
      const mintIx = createMintToInstruction(
        mint,
        recipientATA,
        this.provider.wallet.publicKey, // mint authority
        amountWithDecimals
      );

      transaction.add(mintIx);

      console.log(`\nSending transaction...`);

      // Send transaction using provider
      const signature = await this.provider.sendAndConfirm(transaction);

      this.displayActionComplete(
        `Airdropped ${formattedAmount} CRNCH to ${recipientPubkey.toBase58()}`
      );
      console.log(`Transaction: ${signature}`);
      console.log(`Recipient can now view tokens at: ${recipientATA.toBase58()}`);
    } catch (error) {
      console.error("❌ Error airdropping tokens:", error);
      throw error;
    }
  }
}
