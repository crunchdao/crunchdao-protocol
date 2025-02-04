import { PublicKey } from "@solana/web3.js";

export type AccountWithAddress<T> = {
  address: PublicKey;
  account: T;
};
