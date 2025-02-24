import { readFileSync } from "fs";
import { createClient } from "redis";
import { Prize } from "./types";

// Create and configure Redis client
let redisClient;
let redisStream;

export const connectRedis = async (url: string, stream: string) => {
  const cert = readFileSync("./cli/certs/redis.cert");
  console.log("connecting to redis", url, stream, cert);
  redisClient = createClient({
    url,
    username: process.env.REDIS_USERNAME,
    password: process.env.REDIS_PASSWORD,
    socket: {
      tls: true,
      ca: cert,
    },
  });
  redisClient.on("error", (err) => console.log("Redis Client Error", err));
  redisStream = stream;
  await redisClient.connect();
};

export const disconnectRedis = async () => {
  await redisClient.disconnect();
};

export const getLastPrizeTimestamp = async (): Promise<string> => {
  const lastPrize = await redisClient.XREVRANGE(redisStream, "+", "-", {
    COUNT: 1,
  });
  return lastPrize[lastPrize.length - 1].id.split("-")[0];
};

export const getPrizes = async (from: string, to: string): Promise<Prize[]> => {
  const prizes = await redisClient.XRANGE(redisStream, from, to);
  return prizes.map((message) => {
    const prize = message.message;
    return {
      externalId: message.id,
      player: prize.player,
      prize: prize.prize,
    };
  });
};
