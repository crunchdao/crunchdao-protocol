import { Program } from "@coral-xyz/anchor";
import { Coordinator } from "../../target/types/coordinator";
import { Transaction } from "@solana/web3.js";

function median(values: number[]): number {
  // Sorting values, preventing original array
  // from being mutated.
  values = [...values].sort((a, b) => a - b);

  const half = Math.floor(values.length / 2);

  return values.length % 2 ? values[half] : (values[half - 1] + values[half]) / 2;
}

export const getPriorityFeeMedian = async (program: Program<Coordinator>, tx: Transaction) => {
  const connection = program.provider.connection;
  const priorityFees = await connection.getRecentPrioritizationFees();
  if (priorityFees.length === 0) {
    return 0;
  }
  const median_fee = median(priorityFees.map((fee) => fee.prioritizationFee));
  //return 10% above the median fee
  return median_fee * 1.1;
};
