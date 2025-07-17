/* eslint-disable security/detect-non-literal-fs-filename */
import * as fs from "fs";
import { Prize } from "../../../lib/services/types";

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
