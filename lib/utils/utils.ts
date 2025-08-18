import { Commitment, Connection, SignatureStatus } from "@solana/web3.js";

const COMMITMENT_PROGRESS = ['processed', 'confirmed', 'finalized'];

export async function waitForConfirmation(
  signature: string,
  connection: Connection,
  timeout = 30000,
  commitment?: Commitment
): Promise<SignatureStatus> {
  const startTime = Date.now();

  commitment = commitment ? commitment : "confirmed";
  const commitmentIndex = COMMITMENT_PROGRESS.indexOf(commitment);

  // eslint-disable-next-line no-constant-condition
  while (true) {
    // Fetch the signature status
    const { value } = await connection.getSignatureStatuses([signature]);
    
    const status = value[0];
    if (status) {
      const currentCommitmentIndex = COMMITMENT_PROGRESS.indexOf(status.confirmationStatus);
      if (currentCommitmentIndex >= commitmentIndex) {
        return status;
      }
    }
    
    // Check for timeout
    if (Date.now() - startTime > timeout) {
      throw new Error(`Transaction confirmation timed out waiting for ${commitment} confirmation`);
    }

    // Delay before retrying
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
}

export const usdcInLowestDenomination = (payoutAmount: number) => payoutAmount * 10 ** 6;

export const usdcInLowestDenominationToNumber = (payoutAmount: number) => payoutAmount / 10 ** 6;

// Helper function to shorten pubkeys for display in tables and logs
export function shortenPubkey(pubkey: string, startChars: number = 4, endChars: number = 4): string {
  if (pubkey.length <= startChars + endChars + 3) {
    return pubkey;
  }
  return `${pubkey.slice(0, startChars)}...${pubkey.slice(-endChars)}`;
}
