import { Connection } from "@solana/web3.js";

import { getNetworkConstants } from "../config/network-constants";

export const getCurrentSolanaTimestamp = async (connection: Connection) => {
  const slot = await connection.getSlot("finalized");
  const blockTime = await connection.getBlockTime(slot);
  if (blockTime === null) {
    throw new Error("Block time is not available");
  }
  return BigInt(blockTime);
};

export const getCurrentEpoch = async (connection: Connection, network: string): Promise<bigint> => {
  const timestamp = await getCurrentSolanaTimestamp(connection);
  const { EPOCH_DURATION } = getNetworkConstants(network);
  return timestamp / EPOCH_DURATION;
};

export const epochToDate = (epoch: bigint, network: string): Date => {
  const { EPOCH_DURATION } = getNetworkConstants(network);
  return new Date(Number(epoch * EPOCH_DURATION * 1000n));
};
