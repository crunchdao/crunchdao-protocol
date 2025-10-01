import { Program } from "@coral-xyz/anchor";
import { Coordinator } from "@crunchdao/programs";
import { PublicKey } from "@solana/web3.js";
import { AnchorProvider } from "@coral-xyz/anchor";
import { Account } from "@solana/spl-token";
import { CrunchService, CruncherAccount } from "@crunchdao/crunch-client";

import { log, CruncherService } from "@crunchdao/crunch-client";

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
