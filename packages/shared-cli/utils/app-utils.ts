import { Keypair, PublicKey, LAMPORTS_PER_SOL, Connection } from "@solana/web3.js";
import { waitForConfirmation } from "../../lib/utils/waitForConfirmation";

export async function getTargetAccount(programId: PublicKey): Promise<PublicKey> {
  return (
    await PublicKey.findProgramAddressSync(
      [
        Buffer.from("sdf"), //utils.bytes.utf8.encode(wasm.Constants.TARGET_SEED()),
        Buffer.from("sdf"), //utils.bytes.utf8.encode(wasm.Constants.VOTING_TARGET_SEED()),
      ],
      programId
    )
  )[0];
}

export const requestAirdrop = async (connection: Connection, pubkey: PublicKey, amount: number) => {
  const signature = await connection.requestAirdrop(pubkey, amount * LAMPORTS_PER_SOL);
  await waitForConfirmation(signature, connection);
};

type IdlConstant = {
  name: string;
  type: string;
  value: string;
};

export const seedValueFromConstantName = (
  constants: IdlConstant[],
  name: string
): string | undefined => constants.find((constant) => constant.name === name)?.value;
