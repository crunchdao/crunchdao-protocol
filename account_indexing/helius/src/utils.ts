import { RawWebhookPayload, CoordinatorInstruction, CoordinatorEvent } from "./types";

/**
 * Extract program IDs from a raw transaction
 */
export function extractProgramIds(payload: RawWebhookPayload): string[] {
  const programIds = new Set<string>();

  // Extract from top-level instructions
  payload.transaction.message.instructions.forEach((instruction) => {
    const programId = payload.transaction.message.accountKeys[instruction.programIdIndex];
    if (programId) {
      programIds.add(programId);
    }
  });

  // Extract from inner instructions
  payload.meta.innerInstructions.forEach((inner) => {
    inner.instructions.forEach((instruction) => {
      const programId = payload.transaction.message.accountKeys[instruction.programIdIndex];
      if (programId) {
        programIds.add(programId);
      }
    });
  });

  return Array.from(programIds);
}

/**
 * Check if a raw transaction involved a specific program
 */
export function involvesProgramId(payload: RawWebhookPayload, programId: string): boolean {
  return extractProgramIds(payload).includes(programId);
}

/**
 * Check if a transaction was successful
 */
export function isSuccessfulTransaction(payload: RawWebhookPayload): boolean {
  return payload.meta.err === null;
}

/**
 * Extract account addresses involved in a raw transaction
 */
export function extractAccountAddresses(payload: RawWebhookPayload): string[] {
  return payload.transaction.message.accountKeys;
}

/**
 * Check if a transaction involves a specific account
 */
export function involvesAccount(payload: RawWebhookPayload, accountAddress: string): boolean {
  return payload.transaction.message.accountKeys.includes(accountAddress);
}

/**
 * Extract instruction name from log messages
 */
export function extractInstructionName(payload: RawWebhookPayload): CoordinatorInstruction | null {
  const instructionLog = payload.meta.logMessages.find((log) =>
    log.includes("Program log: Instruction:")
  );

  if (instructionLog) {
    const match = instructionLog.match(/Program log: Instruction: (\w+)/);
    if (match) {
      const instructionName = match[1];
      const camelCase = instructionName.charAt(0).toLowerCase() + instructionName.slice(1);
      const instruction = Object.values(CoordinatorInstruction).find((inst) => inst === camelCase);
      return instruction || CoordinatorInstruction.UNKNOWN;
    }
  }

  return null;
}

/**
 * Extract events from log messages
 */
export function extractEvents(payload: RawWebhookPayload): CoordinatorEvent[] {
  const events: CoordinatorEvent[] = [];

  payload.meta.logMessages.forEach((log) => {
    Object.values(CoordinatorEvent).forEach((event) => {
      if (log.includes(event)) {
        events.push(event);
      }
    });
  });

  return events;
}

/**
 * Get account balance change for a specific account
 */
export function getAccountBalanceChange(
  payload: RawWebhookPayload,
  accountAddress: string
): number | null {
  const accountIndex = payload.transaction.message.accountKeys.indexOf(accountAddress);
  if (accountIndex === -1) {
    return null;
  }

  const preBalance = payload.meta.preBalances[accountIndex] || 0;
  const postBalance = payload.meta.postBalances[accountIndex] || 0;

  return postBalance - preBalance;
}

/**
 * Get all account balance changes
 */
export function getAllBalanceChanges(payload: RawWebhookPayload): Map<string, number> {
  const changes = new Map<string, number>();

  payload.transaction.message.accountKeys.forEach((account, index) => {
    const preBalance = payload.meta.preBalances[index] || 0;
    const postBalance = payload.meta.postBalances[index] || 0;
    const change = postBalance - preBalance;

    if (change !== 0) {
      changes.set(account, change);
    }
  });

  return changes;
}

/**
 * Extract token balance changes
 */
export function getTokenBalanceChanges(payload: RawWebhookPayload): Array<{
  account: string;
  mint: string;
  change: number;
}> {
  const changes: Array<{ account: string; mint: string; change: number }> = [];

  // Match pre and post token balances by account index
  const preBalanceMap = new Map(payload.meta.preTokenBalances.map((tb) => [tb.accountIndex, tb]));
  const postBalanceMap = new Map(payload.meta.postTokenBalances.map((tb) => [tb.accountIndex, tb]));

  // Find all unique account indices
  const allIndices = new Set([
    ...payload.meta.preTokenBalances.map((tb) => tb.accountIndex),
    ...payload.meta.postTokenBalances.map((tb) => tb.accountIndex),
  ]);

  allIndices.forEach((index) => {
    const pre = preBalanceMap.get(index);
    const post = postBalanceMap.get(index);

    if (pre || post) {
      const mint = (pre || post)!.mint;
      const account = payload.transaction.message.accountKeys[index];
      const preAmount = pre ? parseInt(pre.uiTokenAmount.amount) : 0;
      const postAmount = post ? parseInt(post.uiTokenAmount.amount) : 0;
      const change = postAmount - preAmount;

      if (change !== 0) {
        changes.push({ account, mint, change });
      }
    }
  });

  return changes;
}

/**
 * Format lamports to SOL
 */
export function lamportsToSOL(lamports: number): number {
  return lamports / 1_000_000_000;
}

/**
 * Format timestamp to ISO string
 */
export function formatTimestamp(timestamp: number): string {
  return new Date(timestamp * 1000).toISOString();
}

/**
 * Get transaction link for Solana Explorer
 */
export function getExplorerLink(
  signature: string,
  cluster: "mainnet" | "devnet" | "testnet" = "mainnet"
): string {
  const clusterParam = cluster !== "mainnet" ? `?cluster=${cluster}` : "";
  return `https://explorer.solana.com/tx/${signature}${clusterParam}`;
}

/**
 * Log raw webhook payload summary
 */
export function logPayload(payload: RawWebhookPayload): void {
  console.log("=".repeat(80));
  console.log(`Slot: ${payload.slot}`);
  console.log(`Block Time: ${formatTimestamp(payload.blockTime)}`);
  console.log(`Signature: ${payload.transaction.signatures[0]}`);
  console.log(`Success: ${isSuccessfulTransaction(payload)}`);
  console.log(`Fee: ${lamportsToSOL(payload.meta.fee)} SOL`);
  console.log(`Programs: ${extractProgramIds(payload).join(", ")}`);
  console.log(`Accounts: ${payload.transaction.message.accountKeys.length}`);

  const instruction = extractInstructionName(payload);
  if (instruction) {
    console.log(`Instruction: ${instruction}`);
  }

  const events = extractEvents(payload);
  if (events.length > 0) {
    console.log(`Events: ${events.join(", ")}`);
  }

  const balanceChanges = getAllBalanceChanges(payload);
  if (balanceChanges.size > 0) {
    console.log("\nBalance Changes:");
    balanceChanges.forEach((change, account) => {
      console.log(`  ${account}: ${lamportsToSOL(change)} SOL`);
    });
  }

  const tokenChanges = getTokenBalanceChanges(payload);
  if (tokenChanges.length > 0) {
    console.log("\nToken Balance Changes:");
    tokenChanges.forEach((change) => {
      console.log(`  Account: ${change.account}`);
      console.log(`  Mint: ${change.mint}`);
      console.log(`  Change: ${change.change}`);
    });
  }

  console.log("=".repeat(80));
}
