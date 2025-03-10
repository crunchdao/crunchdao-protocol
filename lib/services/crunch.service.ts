import { AnchorProvider, BN, IdlAccounts, Program } from "@coral-xyz/anchor";

import {
  Keypair,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createTransferInstruction,
  getAssociatedTokenAddress,
  getOrCreateAssociatedTokenAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import log from "loglevel";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";
import { getOrCreateAssociatedTokenAccountWithWallet } from "./crunch.token.service";
import { Coordinator } from "../../target/types/coordinator";

import { AccountWithAddress, CruncherModelWithDesiredState } from "./types";
import {
  CrunchAccountService,
  CrunchAccountServiceWithContext,
  CruncherAccount,
  CrunchAccount,
} from "./crunch.account.service";

export type HardwareType = "GPU" | "CPU";
export type DesiredState = "START" | "STOP";

type PayoutCheckpoint = IdlAccounts<Coordinator>["payoutCheckpoint"];

const PAYOUT_BATCH_SIZE = 10;

import { Prize } from "./types";
import { usdcInLowestDenomination } from "../utils/utils";
import { getConstantIntValue } from "../utils/idlutils";
import {
  CruncherServiceDoesNotExistError,
  CruncherServiceNotRegisteredError,
  CruncherServiceWithContext,
} from "./cruncher.service";

type CrunchData = {
  name: string;
  payoutAmount: number;
};

export type CrunchService = {
  getProgram: () => Program<Coordinator>;
  getAccountService: () => CrunchAccountService;
  getRegisteredCruncher: (
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ) => Promise<AccountWithAddress<CruncherAccount>>;
  createCrunch: (crunchData: CrunchData) => Promise<CrunchAccount>;
  startCrunch: (crunchAddress: PublicKey) => Promise<string>;
  endCrunch: (crunchAddress: PublicKey) => Promise<string>;
  createCruncher: (name: string) => Promise<string>;
  registerCruncher: (crunchAddress: PublicKey, name: string) => Promise<string>;
  addOrUpdateModel: (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    submissionId: string,
    resourceId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
  ) => Promise<string>;
  addModel: (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    createModelData: {
      submissionId: string;
      resourceId: string;
      desiredState: DesiredState;
      hardwareType: HardwareType;
    },
  ) => Promise<string>;
  updateModel: (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    updateModelData: {
      submissionId: string | null;
      resourceId: string | null;
      desiredState: DesiredState | null;
      hardwareType: HardwareType | null;
    },
  ) => Promise<string>;
  payoutCheckpointInitialize: (
    crunchAddress: PublicKey,
    start: number,
    end: number,
    prizes: Prize[],
  ) => Promise<string>;
  payoutCheckpointTransfer: (
    crunchAddress: PublicKey,
    batchSize?: number,
  ) => Promise<string>;
  getCheckpointsForStakingRewardProcessing: (
    limit: number,
  ) => Promise<PayoutCheckpoint[]>;
  payoutMargin: (
    crunchAddress: PublicKey,
    authorityKeypair: Keypair,
  ) => Promise<string>;
  depositRewardUsdc: (
    crunchAddress: PublicKey,
    amount: number,
  ) => Promise<string>;
  withdrawUsdcFromCrunch: (
    crunchAddress: PublicKey,
    amount: number,
  ) => Promise<string>;
  getCruncherModels: (
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ) => Promise<CruncherModelWithDesiredState[]>;
  CruncherDoesNotExistError: typeof CruncherServiceDoesNotExistError;
  CruncherNotRegisteredError: typeof CruncherServiceNotRegisteredError;
};

type CrunchContext = {
  program: Program<Coordinator>;
  USDC_TOKEN: PublicKey;
  CRUNCH_DAO_WALLET?: PublicKey;
  remoteSigner?: (tx: string) => { signedTransaction: string };
};

export const CrunchServiceWithContext = function (
  context: CrunchContext,
): CrunchService {
  const { program, USDC_TOKEN, CRUNCH_DAO_WALLET, remoteSigner } = context;

  const crunchAccountService = CrunchAccountServiceWithContext({
    program,
  });

  const WALLET_PUBLIC_KEY = (program.provider as AnchorProvider).wallet
    .publicKey;

  const getProgram = () => program;
  const getAccountService = () => crunchAccountService;
  const cruncherService = CruncherServiceWithContext({
    program,
    remoteSigner,
    CRUNCH_DAO_WALLET,
  });

  async function createCrunch(crunchData: CrunchData): Promise<CrunchAccount> {
    const maxCrunchNameLength = getConstantIntValue(
      program,
      "maxCrunchNameLength",
    );
    if (crunchData.name.length > maxCrunchNameLength) {
      throw new Error(
        `Crunch name can be maximal ${maxCrunchNameLength} characters`,
      );
    }
    const config = await crunchAccountService.getCoordinatorConfig();
    log.info("creating crunch", crunchData.name);
    await program.methods
      .createCrunch(crunchData.name, new BN(crunchData.payoutAmount))
      .accounts({
        usdcMint: config.usdcMint,
      })
      .rpc();

    const crunchAddress = crunchAccountService.getCrunchAddress(
      crunchData.name,
    );
    return await crunchAccountService.getCrunch(crunchAddress);
  }

  const getCruncherModels = async (
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ) => await cruncherService.getCruncherModels(wallet, crunchAddress);

  const getRegisteredCruncher = async (
    wallet: PublicKey,
    crunchAddress: PublicKey,
  ) => await cruncherService.getRegisteredCruncher(wallet, crunchAddress);

  const createCruncher = async (name: string) =>
    await cruncherService.createCruncher(name);

  const registerCruncher = async (crunchAddress: PublicKey, name: string) =>
    await cruncherService.registerCruncher(crunchAddress, name);

  const addOrUpdateModel = async (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    resourceId: string,
    submissionId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
  ) =>
    await cruncherService.addOrUpdateModel(
      crunchAddress,
      modelId,
      signature,
      resourceId,
      submissionId,
      hardwareType,
      desiredState,
    );

  const addModel = async (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    createModelData: {
      submissionId: string;
      resourceId: string;
      desiredState: DesiredState;
      hardwareType: HardwareType;
    },
  ) =>
    await cruncherService.addModel(
      crunchAddress,
      modelId,
      signature,
      createModelData,
    );

  const updateModel = async (
    crunchAddress: PublicKey,
    modelId: string,
    signature: string,
    updateModelData: {
      submissionId: string | null;
      resourceId: string | null;
      desiredState: DesiredState | null;
      hardwareType: HardwareType | null;
    },
  ) =>
    await cruncherService.updateModel(
      crunchAddress,
      modelId,
      signature,
      updateModelData,
    );

  async function depositRewardUsdc(
    crunchAddress: PublicKey,
    amount: number,
  ): Promise<string> {
    log.info(
      "depositing usdc",
      crunchAddress.toBase58(),
      amount,
      WALLET_PUBLIC_KEY.toBase58(),
      USDC_TOKEN.toBase58(),
    );

    const fromAta = await getAssociatedTokenAddress(
      USDC_TOKEN,
      WALLET_PUBLIC_KEY,
    );

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    log.info(
      "fromAta Address",
      fromAta.toBase58(),
      "to Address",
      crunch.rewardVault.toBase58(),
    );
    const ix = createTransferInstruction(
      fromAta,
      crunch.rewardVault,
      WALLET_PUBLIC_KEY, // user must be the signer
      amount * 10 ** 6, // amount in smallest units (e.g. 100 USDC = 100_000_000 if decimals=6)
    );

    const connection = program.provider.connection;
    // Sign transaction, broadcast, and confirm
    const blockhash = await connection.getLatestBlockhash();

    const transaction = new Transaction().add(ix);
    transaction.recentBlockhash = blockhash.blockhash;
    transaction.feePayer = WALLET_PUBLIC_KEY;

    const signed = await (
      program.provider as AnchorProvider
    ).wallet.signTransaction(transaction);
    const signature = await connection.sendRawTransaction(signed.serialize());
    log.debug("Transaction sent: ", signature);
    return signature;
  }

  async function startCrunch(crunchAddress: PublicKey): Promise<string> {
    log.info(
      "starting crunch",
      crunchAddress.toBase58(),
      (program.provider as AnchorProvider).wallet.publicKey.toBase58(),
    );
    const config = await crunchAccountService.getCoordinatorConfig();
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const tx = await program.methods
      .startCrunch()
      .accounts({
        crunch: crunchAddress,
        usdcMint: config.usdcMint,
        rewardVault: crunch.rewardVault,
      })
      .rpc();

    return tx;
  }

  async function endCrunch(crunchAddress: PublicKey): Promise<string> {
    const tx = await program.methods
      .endCrunch()
      .accounts({
        crunch: crunchAddress,
      })
      .rpc();

    return tx;
  }

  const getModelMap = async () => {
    const allModels = await program.account.model.all();
    //create a map of modelId to modelKey
    const modelIdToModelKey = new Map<string, PublicKey>();
    allModels.forEach((model) => {
      modelIdToModelKey.set(model.account.id, model.publicKey);
    });
    return modelIdToModelKey;
  };

  async function payoutCheckpointInitialize(
    crunchAddress: PublicKey,
    start: number,
    end: number,
    prizes: Prize[],
  ): Promise<string> {
    const maxExternalIdLength = getConstantIntValue(
      program,
      "maxExternalIdLength",
    );
    if (prizes.some((prize) => prize.prizeId.length > maxExternalIdLength)) {
      throw new Error(
        `Prize externalId can be of maximal ${maxExternalIdLength} characters`,
      );
    }

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const lastCheckpointIndex = crunch.lastPayoutCheckpointIndex;

    //there is no direct access from modelId to modelKey, so we need to iterate over all models
    //TODO find a better way to do this
    const modelIdToModelKey = await getModelMap();

    modelIdToModelKey.forEach((modelKey, modelId) => {
      log.info("modelIdToModelKey", modelId, modelKey.toBase58());
    });

    log.info(
      "payoutCheckpointInitialize::",
      lastCheckpointIndex,
      start,
      end,
      prizes,
      crunchAccountService
        .getPayoutCheckpointAddress(crunchAddress, lastCheckpointIndex)
        .toBase58(),
      crunchAccountService
        .getPayoutCheckpointAddress(crunchAddress, lastCheckpointIndex + 1)
        .toBase58(),
      crunchAccountService
        .getPayoutCheckpointAddress(crunchAddress, lastCheckpointIndex + 2)
        .toBase58(),
    );

    const onChainPrizes = prizes.map((prize) => {
      log.info("payoutCheckpointInitialize::prize", prize);

      const modelAddress = modelIdToModelKey.get(prize.player);
      if (modelAddress == undefined) {
        throw new Error(`Model address not found for modelId ${prize.player}`);
      }

      log.info(
        "payoutCheckpointInitialize::modelAddress",
        modelAddress.toBase58(),
      );

      return {
        prize: new BN(usdcInLowestDenomination(prize.prize)),
        player: modelAddress,
        externalId: prize.prizeId,
      };
    });

    if (onChainPrizes.length != prizes.length) {
      throw new Error(
        `Number of on-chain prizes does not match number of prizes: ${onChainPrizes.length} != ${prizes.length}`,
      );
    }

    log.info(
      "payoutCheckpointInitialize::creating checkpoint len prices = ",
      onChainPrizes.length,
      start,
      end,
    );

    const tx = await program.methods
      .payoutCheckpointInitialize(
        (lastCheckpointIndex + 1).toString(),
        new BN(start),
        new BN(end),
        onChainPrizes,
      )
      .accounts({
        crunch: crunchAddress,
        previousCheckpoint: crunchAccountService
          .getPayoutCheckpointAddress(crunchAddress, lastCheckpointIndex)
          .toBase58(),
      })
      .rpc();

    return tx;
  }

  async function payoutCheckpointTransfer(
    crunchAddress: PublicKey,
    batchSize: number = PAYOUT_BATCH_SIZE,
  ): Promise<string> {
    log.info(
      "payoutCheckpointTransfer: transferring payout checkpoint",
      crunchAddress.toBase58(),
    );
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const currentCheckpointIndex = crunch.lastPayoutCheckpointIndex;
    const config = await crunchAccountService.getCoordinatorConfig();

    log.info(
      "payoutCheckpointTransfer:: getting last checkpoint account",
      crunchAddress.toBase58(),
    );

    const checkpointAccountWithAddress =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);

    log.info(
      "payoutCheckpointTransfer:: found last checkpoint account",
      checkpointAccountWithAddress.account,
    );

    const checkpoint = checkpointAccountWithAddress.account;

    log.info("payoutCheckpointTransfer:: checkpoint status", checkpoint.status);

    if (checkpoint.status.finished != undefined) {
      throw new Error("Checkpoint has finished already");
    }

    log.info(
      "payoutCheckpointTransfer:: checkpoint prizes",
      checkpoint.prizes.length,
      checkpoint.prizes.filter((p) => p.processed).length,
    );

    const instructions: TransactionInstruction[] = [];
    for (let i = 0; i < checkpoint.prizes.length; i++) {
      const price = checkpoint.prizes[i];
      if (price.processed) {
        log.info(
          "payoutCheckpointTransfer:: skipping processed prize",
          price,
          i,
        );
        continue;
      }
      const modelAddress = price.player;

      const model = await program.account.model.fetch(modelAddress);
      const cruncher = await program.account.cruncher.fetch(model.owner);

      // create a token account for the cruncher
      const cruncherTokenAccount =
        await getOrCreateAssociatedTokenAccountWithWallet(
          program,
          WALLET_PUBLIC_KEY,
          USDC_TOKEN,
          cruncher.wallet,
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID,
        );

      log.info(
        "transferring payout:: current checkpont:",
        currentCheckpointIndex.toString(),
        "price index:",
        i,
        "model address:",
        modelAddress.toBase58(),
        "cruncher wallet:",
        cruncher.wallet.toBase58(),
        "cruncher address:",
        model.owner.toBase58(),
        "cruncher token account:",
        cruncherTokenAccount.address.toBase58(),
        "price",
        price.prize,
      );

      const transferInstruction = await program.methods
        .payoutCheckpointTransfer(currentCheckpointIndex.toString(), i)
        .accounts({
          checkpoint: checkpointAccountWithAddress.address,
          crunch: crunchAddress,
          cruncher: model.owner,
          model: modelAddress,
          usdcMint: config.usdcMint,
          rewardVault: crunch.rewardVault,
          cruncherWallet: cruncher.wallet,
          cruncherWalletAta: cruncherTokenAccount.address,
        })
        .instruction();
      instructions.push(transferInstruction);

      if (instructions.length == batchSize) {
        break;
      }
    }

    const transaction = new Transaction().add(...instructions);

    return await program.provider.sendAndConfirm(transaction);
  }

  async function getCheckpointsForStakingRewardProcessing(
    limit: number,
  ): Promise<PayoutCheckpoint[]> {
    const accounts = await program.account.payoutCheckpoint.all([
      {
        memcmp: {
          offset: 8, // Offset for the `status` field in the coordinator data
          bytes: bs58.encode([2]), // status: CheckpointStatus.Finished
        },
      },
    ]);
    return accounts.map((account) => account.account).slice(0, limit);
  }

  async function withdrawUsdcFromCrunch(
    crunchAddress: PublicKey,
    amount: number,
  ): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();

    const fromAta = await getAssociatedTokenAddress(
      USDC_TOKEN,
      WALLET_PUBLIC_KEY,
    );

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const tx = await program.methods
      .withdrawUsdcFromCrunch(new BN(amount))
      .accounts({
        crunch: crunchAddress,
        usdcMint: config.usdcMint,
        rewardVault: crunch.rewardVault,
        userAta: fromAta,
      })
      .rpc();

    return tx;
  }

  async function payoutMargin(
    crunchAddress: PublicKey,
    authorityKeypair: Keypair,
  ): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();

    const foundationWalletAta = await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      authorityKeypair,
      USDC_TOKEN,
      config.foundationWallet,
      false,
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    );

    const burnWalletAta = await getOrCreateAssociatedTokenAccount(
      program.provider.connection,
      authorityKeypair,
      USDC_TOKEN,
      config.burnWallet,
      false,
      undefined,
      undefined,
      TOKEN_PROGRAM_ID,
      ASSOCIATED_TOKEN_PROGRAM_ID,
    );

    log.info(
      "payout margin to wallets",
      foundationWalletAta.address.toBase58(),
      burnWalletAta.address.toBase58(),
      config.foundationWallet.toBase58(),
      config.burnWallet.toBase58(),
    );

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const tx = await program.methods
      .payoutMargin()
      .accounts({
        crunch: crunchAddress,
        usdcMint: config.usdcMint,
        rewardVault: crunch.rewardVault,
        foundationWalletAta: foundationWalletAta.address,
        burnWalletAta: burnWalletAta.address,
      })
      .rpc();

    return tx;
  }

  return {
    getProgram,
    getRegisteredCruncher,
    getAccountService,
    getCruncherModels,
    createCrunch,
    createCruncher,
    addOrUpdateModel,
    registerCruncher,
    startCrunch,
    endCrunch,
    addModel,
    updateModel,
    payoutCheckpointInitialize,
    payoutCheckpointTransfer,
    getCheckpointsForStakingRewardProcessing,
    payoutMargin,
    depositRewardUsdc,
    withdrawUsdcFromCrunch,
    CruncherDoesNotExistError: cruncherService.CruncherServiceDoesNotExistError,
    CruncherNotRegisteredError:
      cruncherService.CruncherServiceNotRegisteredError,
  };
};
