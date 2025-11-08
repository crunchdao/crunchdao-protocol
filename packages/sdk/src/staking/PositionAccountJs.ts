import { BorshCoder } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { Staking } from "@crunchdao/programs";
import { Position } from "../types";

const POSITION_BUFFER_SIZE = 200;
const POSITIONS_ACCOUNT_SIZE = 40; //POSITION_DATA_LEN

export class PositionAccountJs {
  public owner: PublicKey;
  public positions: (Position | null)[];
  public filledPositions: Position[];

  constructor(buffer: Buffer, idl: Staking) {
    const coder = new BorshCoder(idl);
    let i = 8; // Skip discriminator
    this.owner = new PublicKey(buffer.slice(i, i + 32));
    let numberOfPositions = Math.floor(
      (buffer.length - POSITIONS_ACCOUNT_SIZE) / POSITION_BUFFER_SIZE
    );
    console.log(
      "numberOfPositions",
      numberOfPositions,
      buffer.length,
      POSITIONS_ACCOUNT_SIZE,
      POSITION_BUFFER_SIZE
    );
    i += 32;
    this.positions = [];
    this.filledPositions = [];
    for (let j = 0; j < numberOfPositions; j++) {
      if (buffer[i] === 1) {
        //The on-chain stakeAccountPositions structure stores each position as a borsh::Option<position>.
        // In that encoding the first byte is a discriminant: 0 means None, 1 means Some
        const position = coder.types.decode("position", buffer.subarray(i + 1));
        this.positions.push(position);
        this.filledPositions.push(position);
      } else {
        this.positions.push(null);
      }
      i += POSITION_BUFFER_SIZE;
    }
  }
}
