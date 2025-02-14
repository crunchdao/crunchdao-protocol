import { Program } from "@coral-xyz/anchor";
import { Coordinator } from "@anchortypes/coordinator";
import { PublicKey } from "@solana/web3.js";
import { AnchorProvider } from "@coral-xyz/anchor";
import { CrunchService } from "../lib/services/crunch.service";
import { CruncherAccount } from "../lib/services/crunch.account.service";

export type CruncherData = {
  program: Program<Coordinator>;
  wallet: AnchorProvider["wallet"];
  cruncherAddress: PublicKey;
  cruncher: CruncherAccount;
};

export const cruncherDataFromService = async (
  crunchService: CrunchService
): Promise<CruncherData> => {
  const program = crunchService.getProgram();
  const wallet = (program.provider as AnchorProvider).wallet;
  const cruncherAddress = await crunchService
    .getAccountService()
    .getCruncherAddress(wallet.publicKey);

  const cruncher = await crunchService
    .getAccountService()
    .getCruncher(wallet.publicKey);

  return {
    program,
    wallet,
    cruncherAddress,
    cruncher: cruncher.account,
  };
};
