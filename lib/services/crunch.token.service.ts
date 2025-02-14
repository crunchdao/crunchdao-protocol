import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { PublicKey, Transaction } from "@solana/web3.js";
import {
  Account,
  createAssociatedTokenAccountInstruction,
  getAccount,
  getAssociatedTokenAddress,
  TokenAccountNotFoundError,
  TokenInvalidAccountOwnerError,
} from "@solana/spl-token";

import { Coordinator } from "../../target/types/coordinator";
import { waitForConfirmation } from "../utils/utils";

export async function getOrCreateAssociatedTokenAccountWithWallet(
  program: Program<Coordinator>,
  WALLET_PUBLIC_KEY: PublicKey,
  mint: PublicKey,
  owner: PublicKey,
  allowOwnerOffCurve: boolean,
  programId: PublicKey,
  associatedTokenProgramId: PublicKey
) {
  const connection = program.provider.connection;
  const associatedToken = await getAssociatedTokenAddress(
    mint,
    owner,
    allowOwnerOffCurve,
    programId,
    associatedTokenProgramId
  );

  let account: Account;
  try {
    account = await getAccount(connection, associatedToken);
  } catch (error: unknown) {
    if (
      error instanceof TokenAccountNotFoundError ||
      error instanceof TokenInvalidAccountOwnerError
    ) {
      try {
        const transaction = new Transaction().add(
          createAssociatedTokenAccountInstruction(
            WALLET_PUBLIC_KEY,
            associatedToken,
            owner,
            mint,
            programId,
            associatedTokenProgramId
          )
        );

        console.error(
          "creating token account for ",
          WALLET_PUBLIC_KEY.toBase58()
        );

        const blockhash = await connection.getLatestBlockhash();
        transaction.recentBlockhash = blockhash.blockhash;
        transaction.feePayer = WALLET_PUBLIC_KEY;

        const signed = await (
          program.provider as AnchorProvider
        ).wallet.signTransaction(transaction);
        const signature = await connection.sendRawTransaction(
          signed.serialize()
        );

        await waitForConfirmation(signature, connection);
        // eslint-disable-next-line no-empty
      } catch (error: unknown) {}
      account = await getAccount(connection, associatedToken);
    } else {
      throw error;
    }
  }
  return account;
}
