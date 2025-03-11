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
  cruncherService: CruncherService,
): Promise<CruncherData> => {
  const program = cruncherService.getProgram();
  const wallet = (program.provider as AnchorProvider).wallet;
  const cruncherAddress = await cruncherService
    .getAccountService()
    .getCruncherAddress(wallet.publicKey);

  const cruncher = await cruncherService
    .getAccountService()
    .getCruncher(wallet.publicKey);

  return {
    program,
    wallet,
    cruncherAddress,
    cruncher: cruncher.account,
  };
};

export const payoutCheckpointTransferForPriceIndex = async (
  crunchAddress: PublicKey,
  crunchService: CrunchService,
  priceIndex: number,
  hackerWallet: PublicKey,
  tokenAccount: Account,
  cruncherAddress?: PublicKey,
  passInvalidModelAddress?: boolean,
  priceIndexForHacker?: number,
) => {
  const program = crunchService.getProgram();

  const crunch = await crunchService
    .getAccountService()
    .getCrunch(crunchAddress);
  const currentCheckpointIndex = crunch.lastPayoutCheckpointIndex;
  const config = await crunchService.getAccountService().getCoordinatorConfig();

  const checkpointAccountWithAddress = await crunchService
    .getAccountService()
    .getCurrentPayoutCheckpoint(crunchAddress);

  const checkpoint = checkpointAccountWithAddress.account;

  const price = checkpoint.prizes[priceIndex];

  const modelAddress = passInvalidModelAddress
    ? checkpoint.prizes.filter((p) => p.player != price.player)[0].player
    : price.player;
  const model = await program.account.model.fetch(modelAddress);

  log.info(
    "payoutCheckpointTransferForPriceIndex:: modelAddress",
    price.player.toBase58(),
    modelAddress.toBase58(),
  );

  return program.methods
    .payoutCheckpointTransfer(
      currentCheckpointIndex.toString(),
      priceIndexForHacker ?? priceIndex,
    )
    .accounts({
      checkpoint: checkpointAccountWithAddress.address,
      crunch: crunchAddress,
      cruncher: cruncherAddress ?? model.owner,
      model: modelAddress,
      usdcMint: config.usdcMint,
      rewardVault: crunch.rewardVault,
      cruncherWallet: hackerWallet,
      cruncherWalletAta: tokenAccount.address,
    })
    .rpc();
};
