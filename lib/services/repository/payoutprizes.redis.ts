import { createClient } from "redis";
import { Prize } from "./types";

// Create and configure Redis client
let redisClient;
redisClient.on("error", (err) => console.log("Redis Client Error", err));

const PRIZES_STREAM = "crunch_prizes";

export const connectRedis = async (url: string) => {
  redisClient = createClient({ url });
  await redisClient.connect();
};

export const getLastPrizeTimestamp = async (): Promise<string> => {
  const lastPrize = await redisClient.XREVRANGE(PRIZES_STREAM, "+", "-", {
    COUNT: 1,
  });
  return lastPrize[0].id;
};

export const getPrizes = async (from: string, to: string): Promise<Prize[]> => {
  const prizes = await redisClient.XRANGE(PRIZES_STREAM, from, to);
  return prizes.map((prize) => {
    return {
      external_id: prize.id,
      player: prize.player,
      prize: prize.prize,
    };
  });
};
