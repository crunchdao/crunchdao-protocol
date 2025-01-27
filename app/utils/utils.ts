import {
  Keypair,
  PublicKey,
  LAMPORTS_PER_SOL,
  Connection,
  SignatureStatus,
} from "@solana/web3.js";

import log from "./logging";
export async function getTargetAccount(
  programId: PublicKey
): Promise<PublicKey> {
  return (
    await PublicKey.findProgramAddressSync(
      [
        Buffer.from("sdf"), //utils.bytes.utf8.encode(wasm.Constants.TARGET_SEED()),
        Buffer.from("sdf"), //utils.bytes.utf8.encode(wasm.Constants.VOTING_TARGET_SEED()),
      ],
      programId
    )
  )[0];
}

export const requestAirdrop = async (
  connection: Connection,
  pubkey: PublicKey,
  amount: number
) => {
  const signature = await connection.requestAirdrop(
    pubkey,
    amount * LAMPORTS_PER_SOL
  );
  await waitForConfirmation(signature, connection);
};

export async function waitForConfirmation(
  signature: string,
  connection: Connection,
  timeout = 30000
): Promise<SignatureStatus> {
  const startTime = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    // Fetch the signature status
    const { value } = await connection.getSignatureStatuses([signature]);
    const status = value[0];

    if (
      status &&
      (status.confirmationStatus === "confirmed" ||
        status.confirmationStatus === "finalized")
    ) {
      log.info("Transaction confirmed:", status);
      return status;
    }

    // Check for timeout
    if (Date.now() - startTime > timeout) {
      throw new Error("Transaction confirmation timed out");
    }

    // Delay before retrying
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

type IdlConstant = {
  name: string;
  type: string;
  value: string;
};

export const seedValueFromConstantName = (
  constants: IdlConstant[],
  name: string
): string | undefined =>
  constants.find((constant) => constant.name === name)?.value;

export const usdcInLowestDenomination = (payoutAmount: number) =>
  payoutAmount * 10 ** 6;
