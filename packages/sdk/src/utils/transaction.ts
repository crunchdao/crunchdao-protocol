import { AnchorProvider } from "@coral-xyz/anchor";
import { Connection, Transaction, TransactionInstruction } from "@solana/web3.js";

export const sendTransaction = async function (
  connection: Connection,
  wallet: AnchorProvider["wallet"],
  instructions: TransactionInstruction[],
): Promise<string> {
  // Create a new transaction
  const transaction  = new Transaction();

  // Add all instructions to the transaction
  for (const instruction of instructions) {
    transaction.add(instruction);
  }

    // Set transaction properties
    transaction.feePayer = wallet.publicKey;
    transaction.recentBlockhash = (await connection.getLatestBlockhash()).blockhash;

    // Sign and send the proposal transaction
    let signature: string;
    if (wallet && wallet.signTransaction) {
      const signedTx = await wallet.signTransaction(transaction);
      signature = await connection.sendRawTransaction(signedTx.serialize());
      await connection.confirmTransaction(signature, "confirmed");
    } else {
        throw new Error("No wallet provided for signing the proposal transaction");
    }
    return signature;
}