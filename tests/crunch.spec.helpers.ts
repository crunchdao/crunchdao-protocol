import { Program } from "@coral-xyz/anchor";
import { Coordinator } from "@anchortypes/coordinator";
import { PublicKey } from "@solana/web3.js";
import { AnchorProvider } from "@coral-xyz/anchor";
import { Account } from "@solana/spl-token";
import { CrunchService } from "../lib/services/crunch.service";
import { CruncherAccount } from "../lib/services/crunch.account.service";

import log from "../lib/utils/logging";
import { CruncherService } from "../lib/services/cruncher.service";

export type CruncherData = {
  program: Program<Coordinator>;
  wallet: AnchorProvider["wallet"];
  cruncherAddress: PublicKey;
  cruncher: CruncherAccount;
};

export const cruncherDataFromService = async (
  cruncherService: CruncherService
): Promise<CruncherData> => {
  const program = cruncherService.getProgram();
  const wallet = (program.provider as AnchorProvider).wallet;
  const cruncherAddress = await cruncherService
    .getAccountService()
    .getCruncherAddress(wallet.publicKey);

  const cruncher = await cruncherService.getAccountService().getCruncher(wallet.publicKey);

  return {
    program,
    wallet,
    cruncherAddress,
    cruncher: cruncher.account,
  };
};
