import { AnchorProvider, BN, IdlAccounts, Program } from "@coral-xyz/anchor";

import { Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createTransferInstruction,
  getAccount,
  getAssociatedTokenAddress,
  getOrCreateAssociatedTokenAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import log from "loglevel";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";
import { getOrCreateAssociatedTokenAccountWithWallet } from "./crunch.token.service";
import { Coordinator } from "../../target/types/coordinator";

import {
  CrunchAccountService,
  CrunchAccountServiceWithContext,
  CrunchAccount,
} from "./crunch.account.service";

export type HardwareType = "GPU" | "CPU";
export type DesiredState = "START" | "STOP";

type PayoutCheckpoint = IdlAccounts<Coordinator>["payoutCheckpoint"];

const PAYOUT_BATCH_SIZE = 10;

import { Prize } from "./types";
import { usdcInLowestDenomination } from "../utils/utils";
import { getConstantIntValue } from "../utils/idlutils";

type CrunchData = {
  name: string;
  payoutAmount: number;
  maxModelsPerCruncher: number;
};

export type CrunchService = {
  getProgram: () => Program<Coordinator>;
  getAccountService: () => CrunchAccountService;
  createCrunch: (crunchData: CrunchData) => Promise<CrunchAccount>;
  startCrunch: (crunchName: string) => Promise<string>;
  endCrunch: (crunchName: string) => Promise<string>;
  payoutCheckpointInitialize: (
    crunchName: string,
    start: number,
    end: number,
    prizes: Prize[]
  ) => Promise<string>;
  payoutCheckpointTransfer: (crunchName: string, batchSize?: number) => Promise<string>;
  getCheckpointsForStakingRewardProcessing: (limit: number) => Promise<PayoutCheckpoint[]>;
  payoutMargin: (crunchName: string, authorityKeypair: Keypair) => Promise<string>;
  depositRewardUsdc: (crunchAddress: PublicKey, amount: number) => Promise<string>;
  drainUsdcFromCrunch: (crunchName: string) => Promise<string>;
};

type CrunchContext = {
  program: Program<Coordinator>;
  USDC_TOKEN: PublicKey;
};

export const CrunchServiceWithContext = function (context: CrunchContext): CrunchService {
  const { program, USDC_TOKEN } = context;

  const crunchAccountService = CrunchAccountServiceWithContext({
    program,
  });

  const WALLET_PUBLIC_KEY = (program.provider as AnchorProvider).wallet.publicKey;

  const getProgram = () => program;
  const getAccountService = () => crunchAccountService;

  async function createCrunch(crunchData: CrunchData): Promise<CrunchAccount> {
    const maxCrunchNameLength = getConstantIntValue(program, "maxCrunchNameLength");
    if (crunchData.name.length > maxCrunchNameLength) {
      throw new Error(`Crunch name can be maximal ${maxCrunchNameLength} characters`);
    }
    const config = await crunchAccountService.getCoordinatorConfig();
    log.info("creating crunch", crunchData.name);
    await program.methods
      .createCrunch(
        crunchData.name,
        new BN(usdcInLowestDenomination(crunchData.payoutAmount)),
        crunchData.maxModelsPerCruncher
      )
      .accounts({
        usdcMint: config.usdcMint,
      })
      .rpc();

    const coordinatorAddress = crunchAccountService.getCoordinatorAddress(WALLET_PUBLIC_KEY);
    const crunchAddress = crunchAccountService.getCrunchAddress(
      coordinatorAddress,
      crunchData.name
    );
    return await crunchAccountService.getCrunch(crunchAddress);
  }

  async function depositRewardUsdc(crunchAddress: PublicKey, amount: number): Promise<string> {
    log.info(
      "depositing usdc",
      crunchAddress.toBase58(),
      amount,
      WALLET_PUBLIC_KEY.toBase58(),
      USDC_TOKEN.toBase58()
    );

    const fromAta = await getAssociatedTokenAddress(USDC_TOKEN, WALLET_PUBLIC_KEY);

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    log.info("fromAta Address", fromAta.toBase58(), "to Address", crunch.rewardVault.toBase58());
    const ix = createTransferInstruction(
      fromAta,
      crunch.rewardVault,
      WALLET_PUBLIC_KEY, // user must be the signer
      usdcInLowestDenomination(amount)
    );

    const connection = program.provider.connection;
    // Sign transaction, broadcast, and confirm
    const blockhash = await connection.getLatestBlockhash();

    const transaction = new Transaction().add(ix);
    transaction.recentBlockhash = blockhash.blockhash;
    transaction.feePayer = WALLET_PUBLIC_KEY;

    const signed = await (program.provider as AnchorProvider).wallet.signTransaction(transaction);
    const signature = await connection.sendRawTransaction(signed.serialize());
    log.debug("Transaction sent: ", signature);
    return signature;
  }

  async function startCrunch(crunchName: string): Promise<string> {
    log.info(
      "starting crunch",
      crunchName,
      (program.provider as AnchorProvider).wallet.publicKey.toBase58()
    );
    const config = await crunchAccountService.getCoordinatorConfig();
    const tx = await program.methods
      .startCrunch(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
      })
      .rpc();

    return tx;
  }

  async function endCrunch(crunchName: string): Promise<string> {
    const tx = await program.methods.endCrunch(crunchName).rpc();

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
    crunchName: string,
    start: number,
    end: number,
    prizes: Prize[]
  ): Promise<string> {
    const maxExternalIdLength = getConstantIntValue(program, "maxExternalIdLength");
    if (prizes.some((prize) => prize.prizeId.length > maxExternalIdLength)) {
      throw new Error(`Prize externalId can be of maximal ${maxExternalIdLength} characters`);
    }

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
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
        .toBase58()
    );

    const onChainPrizes = prizes.map((prize) => {
      log.info("payoutCheckpointInitialize::prize", prize);

      const modelAddress = modelIdToModelKey.get(prize.model);
      if (modelAddress == undefined) {
        throw new Error(`Model address not found for modelId ${prize.model}`);
      }

      log.info("payoutCheckpointInitialize::modelAddress", modelAddress.toBase58());

      return {
        prize: new BN(usdcInLowestDenomination(prize.prize)),
        model: modelAddress,
        externalId: prize.prizeId,
      };
    });

    if (onChainPrizes.length != prizes.length) {
      throw new Error(
        `Number of on-chain prizes does not match number of prizes: ${onChainPrizes.length} != ${prizes.length}`
      );
    }

    log.info(
      "payoutCheckpointInitialize::creating checkpoint len prices = ",
      onChainPrizes.length,
      start,
      end
    );

    const tx = await program.methods
      .payoutCheckpointInitialize(
        crunchName,
        (lastCheckpointIndex + 1).toString(),
        new BN(start),
        new BN(end),
        onChainPrizes
      )
      .accounts({
        previousCheckpoint: crunchAccountService
          .getPayoutCheckpointAddress(crunchAddress, lastCheckpointIndex)
          .toBase58(),
      })
      .rpc();

    return tx;
  }

  async function payoutCheckpointTransfer(
    crunchName: string,
    batchSize: number = PAYOUT_BATCH_SIZE
  ): Promise<string> {
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    log.info("payoutCheckpointTransfer: transferring payout checkpoint", crunchAddress.toBase58());
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const currentCheckpointIndex = crunch.lastPayoutCheckpointIndex;
    const config = await crunchAccountService.getCoordinatorConfig();

    log.info(
      "payoutCheckpointTransfer:: getting last checkpoint account",
      crunchAddress.toBase58()
    );

    const checkpointAccountWithAddress =
      await crunchAccountService.getCurrentPayoutCheckpoint(crunchAddress);

    log.info(
      "payoutCheckpointTransfer:: found last checkpoint account",
      checkpointAccountWithAddress.account
    );

    const checkpoint = checkpointAccountWithAddress.account;

    log.info(
      "payoutCheckpointTransfer:: checkpoint status",
      checkpointAccountWithAddress.address,
      checkpoint.status
    );

    if (checkpoint.status.finished != undefined) {
      throw new Error("Checkpoint has finished already");
    }

    log.info(
      "payoutCheckpointTransfer:: checkpoint prizes",
      checkpoint.prizes.length,
      checkpoint.prizes.filter((p) => p.processed).length
    );

    const instructions: TransactionInstruction[] = [];
    for (let i = 0; i < checkpoint.prizes.length; i++) {
      const price = checkpoint.prizes[i];
      if (price.processed) {
        log.info("payoutCheckpointTransfer:: skipping processed prize", price, i);
        continue;
      }
      const modelAddress = price.model;

      const model = await program.account.model.fetch(modelAddress);
      const cruncher = await program.account.cruncher.fetch(model.owner);

      // create a token account for the cruncher
      const cruncherTokenAccount = await getOrCreateAssociatedTokenAccountWithWallet(
        program,
        WALLET_PUBLIC_KEY,
        USDC_TOKEN,
        cruncher.wallet,
        false,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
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
        price.prize
      );

      const address = crunchAccountService.getPayoutCheckpointAddress(
        crunchAddress,
        currentCheckpointIndex
      );
      console.log("payoutCheckpointTransfer:: address", address.toBase58());
      const transferInstruction = await program.methods
        .payoutCheckpointTransfer(crunchName, currentCheckpointIndex.toString(), i)
        .accounts({
          model: modelAddress,
          cruncher: model.owner,
          usdcMint: config.usdcMint,
          cruncherWallet: cruncher.wallet,
          cruncherWalletAta: cruncherTokenAccount.address,
        })
        .instruction();

      log.info("payoutCheckpointTransfer:: transfer instruction", transferInstruction);
      instructions.push(transferInstruction);

      if (instructions.length == batchSize) {
        break;
      }
    }

    const transaction = new Transaction().add(...instructions);

    return await program.provider.sendAndConfirm(transaction);
  }

  async function getCheckpointsForStakingRewardProcessing(
    limit: number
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

  async function drainUsdcFromCrunch(crunchName: string): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();
    const toAta = await getAssociatedTokenAddress(USDC_TOKEN, WALLET_PUBLIC_KEY);
    const crunchAddress = await crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const vaultAddress = crunch.rewardVault;
    const vaultAccount = await getAccount(program.provider.connection, vaultAddress);

    const tx = await program.methods
      .withdrawUsdcFromCrunch(crunchName, new BN(vaultAccount.amount.toString()))
      .accounts({
        usdcMint: config.usdcMint,
        rewardVault: crunch.rewardVault,
        userAta: toAta,
      })
      .rpc();

    return tx;
  }

  async function payoutMargin(crunchName: string, authorityKeypair: Keypair): Promise<string> {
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
      ASSOCIATED_TOKEN_PROGRAM_ID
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
      ASSOCIATED_TOKEN_PROGRAM_ID
    );

    log.info(
      "payout margin to wallets",
      foundationWalletAta.address.toBase58(),
      burnWalletAta.address.toBase58(),
      config.foundationWallet.toBase58(),
      config.burnWallet.toBase58()
    );

    const tx = await program.methods
      .payoutMargin(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
        foundationWalletAta: foundationWalletAta.address,
        burnWalletAta: burnWalletAta.address,
      })
      .rpc();

    return tx;
  }

  return {
    getProgram,
    getAccountService,
    createCrunch,
    startCrunch,
    endCrunch,
    payoutCheckpointInitialize,
    payoutCheckpointTransfer,
    getCheckpointsForStakingRewardProcessing,
    payoutMargin,
    depositRewardUsdc,
    drainUsdcFromCrunch,
  };
};
