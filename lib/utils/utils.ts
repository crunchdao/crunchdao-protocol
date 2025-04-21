import { Commitment, Connection, SignatureStatus } from "@solana/web3.js";

export async function waitForConfirmation(
  signature: string,
  connection: Connection,
  timeout = 30000,
  commitment?: Commitment
): Promise<SignatureStatus> {
  const startTime = Date.now();

  // eslint-disable-next-line no-constant-condition
  while (true) {
    // Fetch the signature status
    const { value } = await connection.getSignatureStatuses([signature]);
    const status = value[0];
    
    if (
      status &&
      (commitment ? status.confirmationStatus === commitment : (status.confirmationStatus === "confirmed" || status.confirmationStatus === "finalized"))
    ) {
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

export const usdcInLowestDenomination = (payoutAmount: number) => payoutAmount * 10 ** 6;
