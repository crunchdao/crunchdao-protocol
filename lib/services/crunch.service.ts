import { AnchorProvider, BN, IdlAccounts, Program } from "@coral-xyz/anchor";

import { PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createTransferInstruction,
  getAccount,
  getAssociatedTokenAddress,
  getAssociatedTokenAddressSync,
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
  ModelAccount,
} from "./crunch.account.service";

export type HardwareType = "GPU" | "CPU";
export type DesiredState = "START" | "STOP";

type PayoutCheckpoint = IdlAccounts<Coordinator>["checkpoint"];

import { AccountWithAddress, Prize } from "./types";
import { usdcInLowestDenomination, usdcInLowestDenominationToNumber } from "../utils/utils";
import { getConstantIntValue } from "../utils/idlutils";

type CrunchData = {
  name: string;
  payoutAmount: number;
  maxModelsPerCruncher: number;
};

type CrunchGetData = {
  name: string;
  rewardVault: PublicKey;
  state: any;
  lastCheckpointIndex: number;
  maxModelsPerCruncher: number;
  payoutAmount: number;
};

type CheckpointCreateResult = {
  transaction: string;
  checkpointAddress: PublicKey;
  checkpointIndex: number;
  paidoutPrizes: {
    prize: number;
    cruncherAddress: PublicKey;
    cruncherName: string;
  }[];
};

type PreparedPrize = {
  prize: number;
  cruncherIndex: number;
  cruncherAddress: PublicKey;
};

type PayoutCheckpointInitializeOptions = {
  groupPrizesByCruncherIndex: boolean;
};

export class ModelNotFoundError extends Error {
  constructor(
    message: string,
    public modelId: string
  ) {
    super(message);
    this.name = "ModelNotFoundError";
    Object.setPrototypeOf(this, ModelNotFoundError.prototype);
  }
}

export class NoModelsRegisteredError extends Error {
  constructor(
    message: string,
    public crunchName: string
  ) {
    super(message);
    this.name = "NoModelsRegisteredError";
    Object.setPrototypeOf(this, NoModelsRegisteredError.prototype);
  }
}

export type CrunchService = {
  getProgram: () => Program<Coordinator>;
  getAccountService: () => CrunchAccountService;
  createCrunch: (crunchData: CrunchData) => Promise<string>;
  createCrunchInstruction: (
    crunchData: CrunchData,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
  startCrunch: (crunchName: string) => Promise<string>;
  startCrunchInstruction: (
    crunchName: string,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
  endCrunch: (crunchName: string) => Promise<string[]>;
  endCrunchInstructions: (
    crunchName: string,
    signer: PublicKey
  ) => Promise<TransactionInstruction[]>;
  checkpointPreparePrizes: (
    crunchName: string,
    prizes: Prize[],
    options?: PayoutCheckpointInitializeOptions
  ) => Promise<PreparedPrize[]>;
  checkpointCreate: (
    crunchName: string,
    preparedPrizes: PreparedPrize[]
  ) => Promise<CheckpointCreateResult>;
  getCheckpointsForStakingRewardProcessing: (limit: number) => Promise<PayoutCheckpoint[]>;
  payoutMargin: (crunchName: string) => Promise<string>;
  depositRewardUsdc: (crunchAddress: PublicKey, amount: number) => Promise<string>;
  depositRewardUsdcInstruction: (
    crunchAddress: PublicKey,
    amount: number,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
  drainUsdcFromCrunch: (crunchName: string) => Promise<string>;
  drainUsdcFromCrunchInstruction: (
    crunchName: string,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
  getCrunch: (crunchName: string) => Promise<CrunchGetData>;
};

type CrunchContext = {
  program: Program<Coordinator>;
};

export const CrunchServiceWithContext = function (context: CrunchContext): CrunchService {
  const { program } = context;

  const crunchAccountService = CrunchAccountServiceWithContext({
    program,
  });

  const WALLET_PUBLIC_KEY = (program.provider as AnchorProvider).wallet.publicKey;

  const getProgram = () => program;
  const getAccountService = () => crunchAccountService;

  async function createCrunch(crunchData: CrunchData): Promise<string> {
    const maxCrunchNameLength = getConstantIntValue(program, "maxCrunchNameLength");
    if (crunchData.name.length > maxCrunchNameLength) {
      throw new Error(`Crunch name can be maximal ${maxCrunchNameLength} characters`);
    }

    const config = await crunchAccountService.getCoordinatorConfig();
    log.info("creating crunch", crunchData.name);
    const tx = await program.methods
      .createCrunch(
        crunchData.name,
        new BN(usdcInLowestDenomination(crunchData.payoutAmount)),
        crunchData.maxModelsPerCruncher
      )
      .accounts({
        usdcMint: config.usdcMint,
      })
      .rpc();

    return tx;
  }

  async function createCrunchInstruction(
    crunchData: CrunchData,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const maxCrunchNameLength = getConstantIntValue(program, "maxCrunchNameLength");
    if (crunchData.name.length > maxCrunchNameLength) {
      throw new Error(`Crunch name can be maximal ${maxCrunchNameLength} characters`);
    }

    const config = await crunchAccountService.getCoordinatorConfig();
    return await program.methods
      .createCrunch(
        crunchData.name,
        new BN(usdcInLowestDenomination(crunchData.payoutAmount)),
        crunchData.maxModelsPerCruncher
      )
      .accounts({
        usdcMint: config.usdcMint,
        signer: signer,
      })
      .instruction();
  }

  async function depositRewardUsdc(crunchAddress: PublicKey, amount: number): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();
    log.info(
      "depositing usdc",
      crunchAddress.toBase58(),
      amount,
      WALLET_PUBLIC_KEY.toBase58(),
      config.usdcMint.toBase58()
    );

    const fromAta = await getAssociatedTokenAddress(config.usdcMint, WALLET_PUBLIC_KEY);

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

  async function depositRewardUsdcInstruction(
    crunchAddress: PublicKey,
    amount: number,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const config = await crunchAccountService.getCoordinatorConfig();
    const fromAta = await getAssociatedTokenAddress(config.usdcMint, signer);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    return createTransferInstruction(
      fromAta,
      crunch.rewardVault,
      signer,
      usdcInLowestDenomination(amount)
    );
  }

  async function getCrunch(crunchName: string): Promise<CrunchGetData> {
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    return {
      name: crunch.name,
      rewardVault: crunch.rewardVault,
      state: crunch.state,
      lastCheckpointIndex: crunch.lastCheckpointIndex,
      maxModelsPerCruncher: crunch.maxModelsPerCruncher,
      payoutAmount: usdcInLowestDenominationToNumber(Number(crunch.payoutAmount)),
    };
  }

  async function startCrunch(crunchName: string): Promise<string> {
    log.info(
      "starting crunch",
      crunchName,
      (program.provider as AnchorProvider).wallet.publicKey.toBase58()
    );
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    log.info("crunch", crunch);

    const config = await crunchAccountService.getCoordinatorConfig();

    const tx = await program.methods
      .startCrunch(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
      })
      .rpc();

    return tx;
  }

  async function startCrunchInstruction(
    crunchName: string,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const config = await crunchAccountService.getCoordinatorConfig();

    return await program.methods
      .startCrunch(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
        signer: signer,
      })
      .instruction();
  }

  async function endCrunch(crunchName: string): Promise<string[]> {
    const endCrunchTx = await program.methods.endCrunch(crunchName).rpc();
    const payoutMarginTx = await payoutMargin(crunchName);
    return [endCrunchTx, payoutMarginTx];
  }

  async function endCrunchInstructions(
    crunchName: string,
    signer: PublicKey
  ): Promise<TransactionInstruction[]> {
    const endCrunchIx = await program.methods
      .endCrunch(crunchName)
      .accounts({
        signer: signer,
      })
      .instruction();

    const payoutMarginIx = await payoutMarginInstruction(crunchName, signer);

    return [endCrunchIx, payoutMarginIx];
  }

  async function payoutMarginInstruction(
    crunchName: string,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const config = await crunchAccountService.getCoordinatorConfig();
    const foundationWalletAta = getAssociatedTokenAddressSync(
      config.usdcMint,
      config.foundationWallet
    );
    const burnWalletAta = getAssociatedTokenAddressSync(config.usdcMint, config.burnWallet);

    return await program.methods
      .payoutMargin(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
        foundationWalletAta: foundationWalletAta,
        burnWalletAta: burnWalletAta,
        signer: signer,
      })
      .instruction();
  }

  const getModelMap = async (crunchAddress: PublicKey, crunchName?: string) => {
    const crunchModelsAddress = crunchAccountService.getCrunchModelsAddress(crunchAddress);

    let crunchModels;
    try {
      crunchModels = await program.account.crunchModels.fetch(crunchModelsAddress);
    } catch (error) {
      // Check if this is an account not found error for the CrunchModels account
      if (error.message && error.message.includes("Account does not exist or has no data")) {
        const message = crunchName
          ? `No models have been registered for crunch "${crunchName}". At least one model must be registered before creating checkpoints.`
          : `No models have been registered for this crunch. At least one model must be registered before creating checkpoints.`;
        throw new NoModelsRegisteredError(message, crunchName || "unknown");
      }
      throw error; // Re-throw if it's a different type of error
    }

    const modelAddresses = crunchModels.models.map((model) => model.modelKey);
    log.debug(
      "crunch models addresses",
      modelAddresses.map((a) => a.toBase58())
    );

    const allModels = await program.account.model.fetchMultiple(modelAddresses);
    //create a map of modelId to modelKey
    const modelIdToModelKey = new Map<string, ModelAccount>();

    allModels.forEach((model) => {
      modelIdToModelKey.set(model.id, model);
    });
    return modelIdToModelKey;
  };

  async function getCruncherAddressToNameMap(
    cruncherAddresses: PublicKey[]
  ): Promise<Map<PublicKey, string>> {
    const crunchers = await program.account.cruncher.fetchMultiple(cruncherAddresses);
    const cruncherNameMap = new Map<PublicKey, string>();
    crunchers.forEach((cruncher, index) => {
      cruncherNameMap.set(cruncherAddresses[index], cruncher.name);
    });
    return cruncherNameMap;
  }

  async function checkpointPreparePrizes(
    crunchName: string,
    prizes: Prize[],
    options?: PayoutCheckpointInitializeOptions
  ): Promise<PreparedPrize[]> {
    if (prizes.length == 0) {
      throw new Error("No prizes provided");
    }

    const groupPrizesByCruncherIndex = options?.groupPrizesByCruncherIndex ?? true;

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const config = await crunchAccountService.getCoordinatorConfig();

    const modelIdToModelKey = await getModelMap(crunchAddress, crunchName);
    const tokenAccountCache = new Set<PublicKey>();

    // Initialize token accounts for all crunchers that are in the prizes
    // Use Promise.all to properly handle async operations
    const uniqueCrunchers = new Set<PublicKey>();
    prizes.forEach((prize) => {
      const model = modelIdToModelKey.get(prize.model);
      if (model) {
        uniqueCrunchers.add(model.owner);
      }
    });

    await Promise.all(
      Array.from(uniqueCrunchers).map(async (cruncherAddress) => {
        if (tokenAccountCache.has(cruncherAddress)) {
          return;
        }

        const cruncher = await program.account.cruncher.fetch(cruncherAddress);
        await getOrCreateAssociatedTokenAccountWithWallet(
          program,
          WALLET_PUBLIC_KEY,
          config.usdcMint,
          cruncher.wallet,
          true,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID
        );

        tokenAccountCache.add(cruncherAddress);
      })
    );

    // Transform prizes to on-chain format
    const onChainPrizes = prizes.map((prize) => {
      const model = modelIdToModelKey.get(prize.model);
      if (!model) {
        throw new ModelNotFoundError(
          `Model address not found for modelId ${prize.model}`,
          prize.model
        );
      }

      const cruncher_index = crunchAccountService.getCruncherIndexInCrunch(crunch, model.owner);
      if (cruncher_index == -1) {
        throw new Error(`Cruncher not found for modelId ${prize.model}`);
      }

      return {
        prize: usdcInLowestDenomination(prize.prize),
        cruncherIndex: cruncher_index,
        cruncherAddress: model.owner,
      };
    });

    if (groupPrizesByCruncherIndex) {
      // Group prizes by cruncherIndex and sum the prize amounts
      const prizesSummedByCruncherIndex: Record<
        number,
        { prize: number; cruncherAddress: PublicKey }
      > = {};

      onChainPrizes.forEach((prize) => {
        if (prizesSummedByCruncherIndex[prize.cruncherIndex]) {
          prizesSummedByCruncherIndex[prize.cruncherIndex].prize += prize.prize;
        } else {
          prizesSummedByCruncherIndex[prize.cruncherIndex] = {
            prize: prize.prize,
            cruncherAddress: prize.cruncherAddress,
          };
        }
      });

      return Object.entries(prizesSummedByCruncherIndex).map(([cruncherIndex, data]) => ({
        prize: data.prize,
        cruncherIndex: parseInt(cruncherIndex),
        cruncherAddress: data.cruncherAddress,
      }));
    } else {
      return onChainPrizes;
    }
  }

  async function checkpointCreate(
    crunchName: string,
    preparedPrizes: PreparedPrize[]
  ): Promise<CheckpointCreateResult> {
    if (preparedPrizes.length == 0) {
      throw new Error("No prepared prizes provided");
    }

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const lastCheckpointIndex = crunch.lastCheckpointIndex;
    const maxPrizesInCheckpoint = getConstantIntValue(program, "maxPrizesInCheckpoint");

    if (preparedPrizes.length > maxPrizesInCheckpoint) {
      throw new Error(`Too many prizes: ${preparedPrizes.length} > ${maxPrizesInCheckpoint}`);
    }

    log.debug(
      "payoutCheckpointInitialize::lastCheckpointIndex::length",
      lastCheckpointIndex,
      preparedPrizes.length
    );

    // Convert prepared prizes to BN format for blockchain transactions
    const onChainPrizesWithSummedAmounts = preparedPrizes.map((prize) => ({
      prize: new BN(prize.prize),
      cruncherIndex: prize.cruncherIndex,
    }));

    // Create index map for cruncher addresses
    const cruncherIndexMap = new Map<number, PublicKey>();
    preparedPrizes.forEach((prize) => {
      cruncherIndexMap.set(prize.cruncherIndex, prize.cruncherAddress);
    });

    log.debug(
      "payoutCheckpointInitialize::creating checkpoint len prizes = ",
      onChainPrizesWithSummedAmounts.length
    );

    const maxPrizesInBatch = getConstantIntValue(program, "maxPrizesInBatch");

    //slice the prizes into batches of maxPrizesInCheckpoint
    const batches = [];
    for (let i = 0; i < onChainPrizesWithSummedAmounts.length; i += maxPrizesInBatch) {
      batches.push(onChainPrizesWithSummedAmounts.slice(i, i + maxPrizesInBatch));
    }

    log.debug("payoutCheckpointInitialize::batches", batches.length);

    const checkPointPda = crunchAccountService.getCheckpointAddress(
      crunchAddress,
      crunch.lastCheckpointIndex + 1
    );

    const paidoutPrizes = batches[0].map((prize) => ({
      prize: usdcInLowestDenominationToNumber(Number(prize.prize)),
      cruncherAddress: cruncherIndexMap.get(prize.cruncherIndex) || PublicKey.default,
    }));

    batches[0].forEach((prize) => {
      log.debug(
        "sending prize, cruncherIndex, microUsdc",
        prize.cruncherIndex,
        Number(prize.prize)
      );
    });

    const tx = await program.methods
      .checkpointInitialize(crunchName, batches[0], batches.length == 1)
      .accounts({
        checkpoint: checkPointPda,
      })
      .rpc();

    log.debug("payoutCheckpointInitialize::batches:initialize", batches[0].length);
    for (let i = 1; i < batches.length; i++) {
      log.debug("payoutCheckpointInitialize::batches:adding", batches[i].length);
      batches[i].forEach((prize) => {
        log.debug(
          "sending prize, cruncherIndex, microUsdc",
          prize.cruncherIndex,
          Number(prize.prize)
        );
        paidoutPrizes.push({
          prize: usdcInLowestDenominationToNumber(Number(prize.prize)),
          cruncherAddress: cruncherIndexMap.get(prize.cruncherIndex) || PublicKey.default,
        });
      });

      await program.methods
        .checkpointAddPrizes(crunchName, batches[i], i == batches.length - 1)
        .rpc();

      log.debug("payoutCheckpointInitialize::batches:added", batches[i].length);
    }

    // summary of the checkpoint
    const cruncherAddressed = paidoutPrizes.map((p) => p.cruncherAddress);
    const cruncherNameMap = await getCruncherAddressToNameMap(cruncherAddressed);
    paidoutPrizes.forEach((p) => {
      p.cruncherName = cruncherNameMap.get(p.cruncherAddress) || "Unknown";
    });

    log.debug("payoutCheckpointInitialize::batches:all", batches.length);
    return {
      transaction: tx,
      checkpointAddress: checkPointPda,
      checkpointIndex: lastCheckpointIndex + 1,
      paidoutPrizes: paidoutPrizes,
    };
  }

  async function getCheckpointsForStakingRewardProcessing(
    limit: number
  ): Promise<PayoutCheckpoint[]> {
    const accounts = await program.account.checkpoint.all([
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
    const toAta = await getAssociatedTokenAddress(config.usdcMint, WALLET_PUBLIC_KEY);
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const vaultAddress = crunch.rewardVault;
    await getAccount(program.provider.connection, vaultAddress);

    const tx = await program.methods
      .drainUsdc(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
        rewardVault: crunch.rewardVault,
        userAta: toAta,
      })
      .rpc();

    return tx;
  }

  async function drainUsdcFromCrunchInstruction(
    crunchName: string,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const config = await crunchAccountService.getCoordinatorConfig();
    const toAta = await getAssociatedTokenAddress(config.usdcMint, signer);
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    return await program.methods
      .drainUsdc(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
        rewardVault: crunch.rewardVault,
        userAta: toAta,
        signer: signer,
      })
      .instruction();
  }

  async function payoutMargin(crunchName: string): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();

    const foundationWalletAta = getAssociatedTokenAddressSync(
      config.usdcMint,
      config.foundationWallet
    );

    const burnWalletAta = getAssociatedTokenAddressSync(config.usdcMint, config.burnWallet);

    log.info(
      "payout margin to wallets",
      foundationWalletAta.toBase58(),
      burnWalletAta.toBase58(),
      config.foundationWallet.toBase58(),
      config.burnWallet.toBase58()
    );

    const tx = await program.methods
      .payoutMargin(crunchName)
      .accounts({
        usdcMint: config.usdcMint,
        foundationWalletAta: foundationWalletAta,
        burnWalletAta: burnWalletAta,
      })
      .rpc();

    return tx;
  }

  return {
    getProgram,
    getAccountService,
    createCrunch,
    createCrunchInstruction,
    startCrunch,
    startCrunchInstruction,
    endCrunch,
    endCrunchInstructions,
    checkpointPreparePrizes,
    checkpointCreate,
    getCheckpointsForStakingRewardProcessing,
    payoutMargin,
    depositRewardUsdc,
    depositRewardUsdcInstruction,
    drainUsdcFromCrunch,
    drainUsdcFromCrunchInstruction,
    getCrunch,
  };
};
