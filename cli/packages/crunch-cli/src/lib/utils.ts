import * as fs from "fs";
import { Prize } from "../../../../../lib/services/types";

export function readPrizeJsonFile(prizeFileName: string): Prize[] {
  const prizeFile = fs.readFileSync(prizeFileName, "utf8");
  const prizes: Prize[] = [];
  const lines = prizeFile.split("\n").filter((line) => line.trim() !== "");
  for (const line of lines) {
    const prize = JSON.parse(line);
    prizes.push(prize);
  }
  return prizes;
}

export const solScanTxLink = (tx: string, network: string) => 
  `https://solscan.io/tx/${tx}?cluster=${network}`;

export const solScanAddressLink = (address: string, network: string) =>
  `https://solscan.io/address/${address}?cluster=${network}`;