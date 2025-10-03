import { Keypair, PublicKey } from "@solana/web3.js";
import nacl from "tweetnacl";
import { decodeUTF8 } from "tweetnacl-util";

export const signModel = (
  keypair: Keypair,
  cruncher_pubkey: PublicKey,
  submissionId: string,
  resourceId: string,
  timestamp: number
) => {
  const message = `${cruncher_pubkey.toBase58()}:${submissionId}:${resourceId}:${timestamp}`;
  const messageBytes = decodeUTF8(message);
  const signature = nacl.sign.detached(messageBytes, keypair.secretKey);
  const hexString = Array.from(signature)
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  return `${hexString}:${timestamp}`;
};
