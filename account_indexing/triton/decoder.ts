import * as anchor from "@coral-xyz/anchor";
import { readFileSync } from "fs";
import { join } from "path";

// Load the IDL
const idlPath = join(__dirname, "../../target/idl/coordinator.json");
const idlJson = JSON.parse(readFileSync(idlPath, "utf8"));

// Create a coder for the coordinator program
const coder = new anchor.BorshInstructionCoder(idlJson);

// Map discriminator to instruction name for quick lookup
const discriminatorMap = new Map<string, string>();
for (const instruction of idlJson.instructions) {
  const discriminator = Buffer.from(instruction.discriminator).toString("hex");
  discriminatorMap.set(discriminator, instruction.name);
}

export interface DecodedInstruction {
  name: string;
  data: any;
}

export function decodeCoordinatorInstruction(instructionData: Buffer): DecodedInstruction | null {
  try {
    // Get the discriminator (first 8 bytes)
    const discriminator = instructionData.subarray(0, 8).toString("hex");

    // Find the instruction name
    const instructionName = discriminatorMap.get(discriminator);
    if (!instructionName) {
      return null;
    }

    // Decode the instruction using Anchor's coder
    const decoded = coder.decode(instructionData);
    if (!decoded) {
      return null;
    }

    return {
      name: decoded.name,
      data: decoded.data,
    };
  } catch (error) {
    console.error("Error decoding instruction:", error);
    return null;
  }
}

export function formatDecodedInstruction(decoded: DecodedInstruction): string {
  const lines: string[] = [];
  lines.push(`\n${"=".repeat(60)}`);
  lines.push(`Instruction: ${decoded.name}`);
  lines.push(`${"=".repeat(60)}`);

  // Format the data
  for (const [key, value] of Object.entries(decoded.data)) {
    const formattedValue = formatValue(value);
    lines.push(`  ${key}: ${formattedValue}`);
  }

  lines.push(`${"=".repeat(60)}\n`);
  return lines.join("\n");
}

function formatValue(value: any): string {
  if (value === null || value === undefined) {
    return "null";
  }

  if (typeof value === "string") {
    return `"${value}"`;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Buffer.isBuffer(value)) {
    return `Buffer(${value.length} bytes)`;
  }

  if (value instanceof Uint8Array) {
    return `Uint8Array(${value.length} bytes)`;
  }

  if (typeof value === "object") {
    // Handle PublicKey
    if (value.constructor?.name === "PublicKey") {
      return value.toString();
    }

    // Handle BN (Big Number)
    if (value.constructor?.name === "BN") {
      return value.toString();
    }

    // Handle arrays
    if (Array.isArray(value)) {
      if (value.length === 0) return "[]";
      if (value.length > 5) {
        return `[${value.slice(0, 5).map(formatValue).join(", ")}... (${value.length} items)]`;
      }
      return `[${value.map(formatValue).join(", ")}]`;
    }

    // Handle objects
    return JSON.stringify(value, null, 2);
  }

  return String(value);
}
