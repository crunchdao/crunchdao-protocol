/**
 * Instruction decoder for Coordinator program
 * Uses the program IDL to decode raw instruction data
 */

import { BorshCoder, Idl } from "@coral-xyz/anchor";
import { RawWebhookPayload, CoordinatorInstruction, COORDINATOR_PROGRAM_ID } from "./types";
import coordinatorIdl from "./coordinator-idl.json";

/**
 * Decoded instruction data with typed parameters
 */
export interface DecodedInstruction {
  name: CoordinatorInstruction;
  data: any;
}

/**
 * Coordinator program coder instance
 */
let coder: BorshCoder | null = null;

/**
 * Initialize the coder with the Coordinator IDL
 */
function getCoder(): BorshCoder {
  if (!coder) {
    coder = new BorshCoder(coordinatorIdl as Idl);
  }
  return coder;
}

/**
 * Convert snake_case to camelCase
 */
function snakeToCamel(str: string): string {
  return str.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
}

/**
 * Map instruction name to CoordinatorInstruction enum
 */
function mapInstructionName(name: string): CoordinatorInstruction {
  const camelCase = snakeToCamel(name);
  const instruction = Object.values(CoordinatorInstruction).find(
    (inst) => inst.toLowerCase() === camelCase.toLowerCase()
  );
  return instruction || CoordinatorInstruction.UNKNOWN;
}

/**
 * Decode instruction data from raw transaction
 */
export function decodeInstruction(payload: RawWebhookPayload): DecodedInstruction | null {
  try {
    const coder = getCoder();

    // Find the instruction for the Coordinator program
    const instruction = payload.transaction.message.instructions.find((inst) => {
      const programId = payload.transaction.message.accountKeys[inst.programIdIndex];
      return programId === COORDINATOR_PROGRAM_ID;
    });

    if (!instruction) {
      return null;
    }

    // Decode the instruction data
    const decoded = coder.instruction.decode(instruction.data, "base58");

    if (!decoded) {
      return null;
    }

    return {
      name: mapInstructionName(decoded.name),
      data: decoded.data,
    };
  } catch (error) {
    console.error("Error decoding instruction:", error);
    return null;
  }
}

/**
 * Decode all instructions in a transaction
 */
export function decodeAllInstructions(payload: RawWebhookPayload): DecodedInstruction[] {
  const decoded: DecodedInstruction[] = [];
  const coder = getCoder();

  // Decode top-level instructions
  payload.transaction.message.instructions.forEach((inst) => {
    const programId = payload.transaction.message.accountKeys[inst.programIdIndex];
    if (programId === COORDINATOR_PROGRAM_ID) {
      try {
        const decodedInst = coder.instruction.decode(inst.data, "base58");
        if (decodedInst) {
          decoded.push({
            name: mapInstructionName(decodedInst.name),
            data: decodedInst.data,
          });
        }
      } catch (error) {
        console.error("Error decoding top-level instruction:", error);
      }
    }
  });

  // Decode inner instructions
  payload.meta.innerInstructions.forEach((inner) => {
    inner.instructions.forEach((inst) => {
      const programId = payload.transaction.message.accountKeys[inst.programIdIndex];
      if (programId === COORDINATOR_PROGRAM_ID) {
        try {
          const decodedInst = coder.instruction.decode(inst.data, "base58");
          if (decodedInst) {
            decoded.push({
              name: mapInstructionName(decodedInst.name),
              data: decodedInst.data,
            });
          }
        } catch (error) {
          console.error("Error decoding inner instruction:", error);
        }
      }
    });
  });

  return decoded;
}

/**
 * Get instruction accounts mapping
 */
export function getInstructionAccounts(
  payload: RawWebhookPayload,
  instructionName: string
): Record<string, string> {
  const accounts: Record<string, string> = {};

  // Find the instruction in the IDL
  const idl = coordinatorIdl as Idl;
  const instructionDef = idl.instructions.find(
    (inst) => snakeToCamel(inst.name) === instructionName
  );

  if (!instructionDef) {
    return accounts;
  }

  // Find the instruction in the transaction
  const instruction = payload.transaction.message.instructions.find((inst) => {
    const programId = payload.transaction.message.accountKeys[inst.programIdIndex];
    return programId === COORDINATOR_PROGRAM_ID;
  });

  if (!instruction || !instructionDef.accounts) {
    return accounts;
  }

  // Map account indices to names
  instructionDef.accounts.forEach((accountDef: any, index: number) => {
    const accountIndex = instruction.accounts[index];
    if (accountIndex !== undefined) {
      const accountPubkey = payload.transaction.message.accountKeys[accountIndex];
      accounts[accountDef.name] = accountPubkey;
    }
  });

  return accounts;
}
