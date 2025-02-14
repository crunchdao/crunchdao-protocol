import { Prize } from "./types";

//set it to now
const LAST_PRIZE_TIMESTAMP = new Date().getTime();
const NUMBER_OF_PRIZES = 10;

const PLAYER_IDS = ["id_1", "id_2"];

export const getLastPrizeTimestamp = async (): Promise<number> =>
  LAST_PRIZE_TIMESTAMP;

export const getPrizes = async (
  from: string,
  to: string,
  player?: string | null,
  length?: number
): Promise<Prize[]> => {
  //return a random list of N of prizes
  const numberOfPrizes = length ?? NUMBER_OF_PRIZES;
  const prizes: Prize[] = [];
  for (let i = 0; i < numberOfPrizes; i++) {
    prizes.push({
      externalId: `prize_${i}`,
      player: player ?? PLAYER_IDS[i % PLAYER_IDS.length],
      prize: Math.floor(Math.random() * 1000) + 1,
    });
  }
  return prizes;
};
