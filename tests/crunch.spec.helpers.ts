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

export const payoutCheckpointTransferForPriceIndex = async (
  crunchName: string,
  crunchService: CrunchService,
  priceIndex: number,
  hackerWallet: PublicKey,
  tokenAccount: Account,
  cruncherAddress?: PublicKey,
  passInvalidModelAddress?: boolean,
  priceIndexForHacker?: number
) => {
  const program = crunchService.getProgram();
  const wallet = (program.provider as AnchorProvider).wallet;
  const coordinatorAddress = crunchService
    .getAccountService()
    .getCoordinatorAddress(wallet.publicKey);
  const crunchAddress = crunchService
    .getAccountService()
    .getCrunchAddress(coordinatorAddress, crunchName);
  const crunch = await crunchService.getAccountService().getCrunch(crunchAddress);
  const currentCheckpointIndex = crunch.lastPayoutCheckpointIndex;
  const config = await crunchService.getAccountService().getCoordinatorConfig();

  const checkpointAccountWithAddress = await crunchService
    .getAccountService()
    .getCurrentPayoutCheckpoint(crunchAddress);

  const checkpoint = checkpointAccountWithAddress.account;

  const price = checkpoint.prizes[priceIndex];

  const modelAddress = passInvalidModelAddress
    ? checkpoint.prizes.filter((p) => p.model != price.model)[0].model
    : price.model;
  const model = await program.account.model.fetch(modelAddress);

  log.info(
    "payoutCheckpointTransferForPriceIndex:: modelAddress",
    price.model.toBase58(),
    modelAddress.toBase58()
  );

  return program.methods
    .payoutCheckpointTransfer(
      crunchName,
      currentCheckpointIndex.toString(),
      priceIndexForHacker ?? priceIndex
    )
    .accounts({
      cruncher: cruncherAddress ?? model.owner,
      model: modelAddress,
      usdcMint: config.usdcMint,
      cruncherWallet: hackerWallet,
      cruncherWalletAta: tokenAccount.address,
    })
    .rpc();
};
