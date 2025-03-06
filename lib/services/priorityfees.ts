/*
    This function returns the add priority fees instruction for the given transaction
    It uses the priority fees api to get the priority fees for the given transaction
    It then returns the add priority fees instruction for the given transaction

    ComputeBudgetProgram.setComputeUnitPrice({ microLamports: number })
    will set the priority fee per compute unit for the transaction to the given number
    
    https://docs.helius.dev/solana-apis/priority-fee-api the helios api will return an estimate for the best priority fee to pay.
    Helius'  getPriorityFeeEstimate is a RPC method that provides fee recommendations based on historical data. Most importantly, it considers both global and local fee markets.

    The transaction sould also set the compute unit limit to set the new compute budget. 
    The value provided will replace the default value. 
    Transactions should request the minimum amount of CU required for execution to maximize throughput, or minimize fees.

    There are apis to estimate the compute unit consumption for a transaction before sending it.
    getComputeUnitEstimateForTransactionMessageFactory in kit.js.

    https://solana.com/developers/cookbook/transactions/add-priority-fees
    While these estimates are quite accurate they are not perfect. So you may want to add a
    buffer if you expect that the transaction may consume more compute units than estimated.
    Its not possible to exactly know what the transaction will consume when
    you send it in the future. The state may change. You can add a buffer to the estimate to account for this.
    estimatedComputeUnits += 1000;
    estimatedComputeUnits *= 1.1;
    You can read more about the issue here: https://github.com/solana-labs/solana-web3.js/tree/master/packages/library#getcomputeunitestimatefortransactionmessagefactoryrpc

    Good watching SolAndy
    https://www.youtube.com/watch?v=8HBBmrkeFX0
    https://www.youtube.com/watch?v=5_tgXl0yxkU
*/

import { ComputeBudgetProgram, Transaction } from "@solana/web3.js";

const BASE_CU = 2_00_000;
const MAX_CU = 1_400_000;

const CU = (numberOfInstructions: number) =>
  Math.max(MAX_CU, BASE_CU * numberOfInstructions);

export async function addPriorityFeesInstruction(
  tx: Transaction,
  numberOfInstructions: number,
): Promise<number> {
  const modifyComputeUnits = ComputeBudgetProgram.setComputeUnitLimit({
    units: CU(numberOfInstructions),
  });

  const addPriorityFee = ComputeBudgetProgram.setComputeUnitPrice({
    microLamports: CU(numberOfInstructions),
  });

  tx.add(modifyComputeUnits);
  tx.add(addPriorityFee);

  const response = await fetch(
    `${process.env.PRIORITY_FEES_API_URL}/priority-fees`,
  );
  const data = await response.json();
  return data.priorityFees;
}

export async function getComputeUnitEstimateForTransactionMethodBuilder(
  tx: MethodBuilder,
) {
  const estimate =
    await getComputeUnitEstimateForTransactionMessageFactoryRpc(tx);
  return estimate;
}
