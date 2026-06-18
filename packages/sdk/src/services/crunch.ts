import { AnchorProvider, BN, IdlAccounts, Program } from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
} from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createTransferInstruction,
  getAssociatedTokenAddress,
  getAssociatedTokenAddressSync,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";
import { Coordinator } from "@crunchdao/programs";
import { CrunchAccountService, CrunchAccountServiceWithContext } from "./crunch-account";
import { getOrCreateAssociatedTokenAccountWithWallet } from "./crunch-token";
import {
  getConstantIntValue,
  usdcInLowestDenomination,
  usdcInLowestDenominationToNumber,
  log,
  clientConfigFromProgram,
} from "../utils";
import { ModelAccount, Prize } from "../types";
import { CrunchModelsService } from "./crunch-models";

type PayoutCheckpoint = IdlAccounts<Coordinator>["checkpoint"];

export type HardwareType = "GPU" | "CPU" | "";
export type DesiredState = "START" | "STOP" | "";

export type CrunchData = {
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

export type PreparedPrize = {
  prize: number;
  cruncherIndex: number;
  cruncherAddress: PublicKey;
  cruncherName: string;
};

export class ModelNotFoundError extends Error {
  constructor(message: string, public modelId: string) {
    super(message);
    this.name = "ModelNotFoundError";
    Object.setPrototypeOf(this, ModelNotFoundError.prototype);
  }
}

export class NoModelsRegisteredError extends Error {
  constructor(message: string, public crunchName: string) {
    super(message);
    this.name = "NoModelsRegisteredError";
    Object.setPrototypeOf(this, NoModelsRegisteredError.prototype);
  }
}

export type StartCrunchOptions = {
  useZeroCopyCrunchModels?: boolean;
};

const CRUNCH_MODELS_ZEROCOPY_SPACE = 200_000;

export async function withCreateZeroCopyCrunchModels(
  connection: Connection,
  payer: PublicKey,
  programId: PublicKey,
  instructions: TransactionInstruction[]
): Promise<Keypair> {
  const crunchModelsKp = Keypair.generate();
  const lamports = await connection.getMinimumBalanceForRentExemption(CRUNCH_MODELS_ZEROCOPY_SPACE);

  instructions.push(
    SystemProgram.createAccount({
      fromPubkey: payer,
      newAccountPubkey: crunchModelsKp.publicKey,
      lamports: lamports,
      space: CRUNCH_MODELS_ZEROCOPY_SPACE,
      programId: programId,
    })
  );

  return crunchModelsKp;
}

export type CrunchService = {
  getProgram: () => Program<Coordinator>;
  getAccountService: () => CrunchAccountService;
  createCrunchInstruction: (
    crunchData: CrunchData,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
  setupCrunchModels: (crunchName: string, signer: PublicKey) => Promise<TransactionInstruction>;
  startCrunchInstruction: (
    crunchName: string,
    signer: PublicKey,
    startCrunchOptions?: StartCrunchOptions
  ) => Promise<{
    instructions: TransactionInstruction[];
    partialSigners: Keypair[];
  }>;
  endCrunchInstructions: (
    crunchName: string,
    signer: PublicKey
  ) => Promise<TransactionInstruction[]>;
  checkpointPreparePrizes: (crunchName: string, prizes: Prize[]) => Promise<PreparedPrize[]>;
  checkpointCreate: (
    crunchName: string,
    preparedPrizes: PreparedPrize[],
    coordinatorWallet?: PublicKey
  ) => Promise<TransactionInstruction[]>;
  getCheckpointsForStakingRewardProcessing: (limit: number) => Promise<PayoutCheckpoint[]>;
  payoutMargin: (crunchName: string) => Promise<string>;
  depositRewardUsdcInstruction: (
    crunchAddress: PublicKey,
    amount: number,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
  drainUsdcFromCrunchInstruction: (
    crunchName: string,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
  sweepTokenAccountsInstruction: (
    crunchName: string,
    signer: PublicKey,
    sourceAccounts: PublicKey[]
  ) => Promise<TransactionInstruction>;
  getCrunch: (crunchName: string) => Promise<CrunchGetData>;
  createTokenAccounts: (crunchers: Set<PublicKey>) => Promise<void>;
  rescueFunds: (
    crunchName: string,
    closeStrayAccount: boolean,
    signer: PublicKey
  ) => Promise<TransactionInstruction>;
};

type CrunchContext = {
  program: Program<Coordinator>;
};

export const CrunchServiceWithContext = function (context: CrunchContext): CrunchService {
  const { program } = context;

  //through trial and error this was determined to be the largest possible value
  //the value in the const is too large. Needs deploy to get updated in chain so for now hardcoding it here.
  const MAX_PRIZES_IN_BATCH = 60;
  const crunchAccountService = CrunchAccountServiceWithContext({
    program,
  });

  const WALLET_PUBLIC_KEY = (program.provider as AnchorProvider).wallet.publicKey;

  const getProgram = () => program;
  const getAccountService = () => crunchAccountService;

  async function createCrunchInstruction(
    crunchData: CrunchData,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const maxCrunchNameLength = getConstantIntValue(program, "maxCrunchNameLength");
    if (crunchData.name.length > maxCrunchNameLength) {
      throw new Error(`Crunch name can be maximal ${maxCrunchNameLength} characters`);
    }

    /*const coordinatorPoolProgram = new Program<CoordinatorPool>(
      CoordinatorPoolIDL,
      program.provider
    );*/

    //const poolConfig = await getCoordinatorPoolConfig(coordinatorPoolProgram);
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

  async function depositRewardUsdcInstruction(
    crunchAddress: PublicKey,
    amount: number,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const config = await crunchAccountService.getCoordinatorConfig();
    const fromAta = await getAssociatedTokenAddress(config.usdcMint, signer, true);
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

  async function setupCrunchModels(
    crunchName: string,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    return await program.methods
      .setupCrunchModels(crunchName)
      .accounts({
        signer,
      })
      .instruction();
  }

  async function startCrunchInstruction(
    crunchName: string,
    signer: PublicKey,
    startCrunchOptions?: StartCrunchOptions
  ): Promise<{
    instructions: TransactionInstruction[];
    partialSigners: Keypair[];
  }> {
    const useZeroCopyCrunchModels = startCrunchOptions?.useZeroCopyCrunchModels || false;

    const config = await crunchAccountService.getCoordinatorConfig();

    const instructions: TransactionInstruction[] = [];
    const partialSigners: Keypair[] = [];
    if (useZeroCopyCrunchModels) {
      const crunchModelsKp = await withCreateZeroCopyCrunchModels(
        program.provider.connection,
        signer,
        program.programId,
        instructions
      );
      partialSigners.push(crunchModelsKp);
      instructions.push(
        await program.methods
          .setupCrunchModelsZerocopy(crunchName)
          .accountsPartial({
            crunchModelsZeroCopy: crunchModelsKp.publicKey,
            crunchModels: null,
            signer: signer,
          })
          .instruction()
      );
    } else {
      instructions.push(
        await program.methods
          .setupCrunchModels(crunchName)
          .accounts({
            signer: signer,
          })
          .instruction()
      );
    }

    instructions.push(
      await program.methods
        .startCrunch(crunchName)
        .accounts({
          usdcMint: config.usdcMint,
          signer: signer,
        })
        .instruction()
    );

    return { instructions, partialSigners };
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
      config.foundationWallet,
      true
    );
    const burnWalletAta = getAssociatedTokenAddressSync(config.usdcMint, config.burnWallet, true);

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
    const clientConfig = await clientConfigFromProgram(program);
    const crunchModelsSvc = new CrunchModelsService(crunchAddress, clientConfig);

    let crunchModels;
    try {
      crunchModels = await crunchModelsSvc.getCrunchModels();
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof (error as { message?: unknown }).message === "string" &&
        (error as { message: string }).message.includes("Account does not exist or has no data")
      ) {
        const message = crunchName
          ? `No models have been registered for crunch "${crunchName}". At least one model must be registered before creating checkpoints.`
          : `No models have been registered for this crunch. At least one model must be registered before creating checkpoints.`;
        throw new NoModelsRegisteredError(message, crunchName || "unknown");
      }
      log.error("Error fetching crunch models", { error });
      throw error; // Re-throw if it's a different type of error
    }

    const modelAddresses = crunchModels.map((model) => model.modelKey);
    log.debug(
      "crunch models addresses",
      modelAddresses.map((a) => a.toBase58())
    );
    const allModels = await program.account.model.fetchMultiple(modelAddresses);
    //create a map of modelId to modelKey
    const modelIdToModelKey = new Map<string, ModelAccount>();

    allModels.forEach((model) => {
      if (model !== null) {
        modelIdToModelKey.set(model.id, model);
      }
    });
    return modelIdToModelKey;
  };

  async function createTokenAccounts(crunchers: Set<PublicKey>): Promise<void> {
    const config = await crunchAccountService.getCoordinatorConfig();

    // Initialize token accounts for all crunchers that are in the prizes
    // Collect unique cruncher addresses from prizes
    await Promise.all(
      Array.from(crunchers).map(async (cruncherAddress) => {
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
      })
    );
  }

  async function rescueFunds(
    crunchName: string,
    closeStrayAccount: boolean,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const config = await crunchAccountService.getCoordinatorConfig();

    return await program.methods
      .rescueFunds(crunchName, closeStrayAccount)
      .accounts({
        usdcMint: config.usdcMint,
        signer: signer,
      })
      .instruction();
  }

  async function getCruncherAddressToNameMap(
    cruncherAddresses: PublicKey[]
  ): Promise<Map<PublicKey, string>> {
    const crunchers = await program.account.cruncher.fetchMultiple(cruncherAddresses);
    const cruncherNameMap = new Map<PublicKey, string>();
    crunchers.forEach((cruncher, index) => {
      if (cruncher) {
        cruncherNameMap.set(cruncherAddresses[index], cruncher.name);
      }
    });
    return cruncherNameMap;
  }

  async function checkpointPreparePrizes(
    crunchName: string,
    prizes: Prize[]
  ): Promise<PreparedPrize[]> {
    if (prizes.length == 0) {
      throw new Error("No prizes provided");
    }

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    log.debug("creating modelMap", { crunchAddress, crunchName });
    const modelIdToModelKey = await getModelMap(crunchAddress, crunchName);
    // Transform prizes to on-chain format
    const onChainPrizes = await Promise.all(
      prizes.map(async (prize) => {
        const model = modelIdToModelKey.get(prize.model);
        if (!model) {
          throw new ModelNotFoundError(
            `Model address not found for modelId ${prize.model}`,
            prize.model
          );
        }

        const cruncher_index = await crunchAccountService.getCruncherIndexInCrunch(
          crunchAddress,
          model.owner
        );
        if (cruncher_index == -1) {
          throw new Error(`Cruncher not found for modelId ${prize.model}`);
        }

        return {
          prize: prize.prize,
          cruncherIndex: cruncher_index,
          cruncherAddress: model.owner,
        };
      })
    );

    // Get unique cruncher addresses for name fetching
    const uniqueCruncherAddresses = [
      ...new Set(onChainPrizes.map((prize) => prize.cruncherAddress)),
    ];
    const cruncherNameMap = await getCruncherAddressToNameMap(uniqueCruncherAddresses);

    let result: PreparedPrize[];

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

    result = Object.entries(prizesSummedByCruncherIndex).map(([cruncherIndex, data]) => ({
      prize: data.prize,
      cruncherIndex: parseInt(cruncherIndex),
      cruncherAddress: data.cruncherAddress,
      cruncherName: cruncherNameMap.get(data.cruncherAddress) || "Unknown",
    }));

    // Sort by prize amount (highest first)
    result.sort((a, b) => b.prize - a.prize);
    return result;
  }

  async function checkpointCreate(
    crunchName: string,
    preparedPrizes: PreparedPrize[],
    coordinatorWallet?: PublicKey
  ): Promise<TransactionInstruction[]> {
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
      "checkpointCreate::lastCheckpointIndex::length",
      lastCheckpointIndex,
      preparedPrizes.length
    );

    // Convert prepared prizes to BN format for blockchain transactions
    const onChainPrizesWithSummedAmounts = preparedPrizes.map((prize) => ({
      prize: new BN(prize.prize),
      cruncherIndex: prize.cruncherIndex,
      cruncherAddress: prize.cruncherAddress,
    }));

    log.debug(
      `checkpointCreate::creating checkpoint in batches of ${MAX_PRIZES_IN_BATCH} len prizes = ${onChainPrizesWithSummedAmounts.length}`
    );

    //slice the prizes into batches of maxPrizesInCheckpoint
    const batches = [];
    for (let i = 0; i < onChainPrizesWithSummedAmounts.length; i += MAX_PRIZES_IN_BATCH) {
      batches.push(onChainPrizesWithSummedAmounts.slice(i, i + MAX_PRIZES_IN_BATCH));
    }

    log.debug("checkpointCreate::batches", batches.length);

    const nextCheckpointIndex = crunch.lastCheckpointIndex + 1;
    const checkPointPda = crunchAccountService.getCheckpointAddress(
      crunchAddress,
      nextCheckpointIndex
    );

    const instructions: TransactionInstruction[] = [];

    // Determine the coordinator wallet (for multisig compatibility)
    const coordinatorAuthority = coordinatorWallet || WALLET_PUBLIC_KEY;

    // Create the first checkpoint initialization instruction
    const initializeIx = await program.methods
      .checkpointInitialize(crunchName, batches[0], batches.length == 1)
      .accounts({
        signer: coordinatorAuthority,
        checkpoint: checkPointPda,
      })
      .instruction();

    instructions.push(initializeIx);

    log.debug("checkpointCreate::checkpointInitialize:initialized", batches[0].length);

    // Create additional batch instructions if needed
    for (let i = 1; i < batches.length; i++) {
      log.debug("checkpointCreate::addPrizes::batches:adding", batches[i].length);
      const addPrizesIx = await program.methods
        .checkpointAddPrizes(crunchName, nextCheckpointIndex, batches[i], i == batches.length - 1)
        .accounts({
          signer: coordinatorAuthority,
        })
        .instruction();
      instructions.push(addPrizesIx);
    }

    log.debug("checkpointCreate::addPrizes::batches:all", batches.length);
    return instructions;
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

  async function drainUsdcFromCrunchInstruction(
    crunchName: string,
    signer: PublicKey
  ): Promise<TransactionInstruction> {
    const config = await crunchAccountService.getCoordinatorConfig();
    const toAta = await getAssociatedTokenAddress(config.usdcMint, signer, true);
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

  async function sweepTokenAccountsInstruction(
    crunchName: string,
    signer: PublicKey,
    sourceAccounts: PublicKey[]
  ): Promise<TransactionInstruction> {
    const config = await crunchAccountService.getCoordinatorConfig();

    if (sourceAccounts.length !== 1) {
      throw new Error("sweepTokenAccountsInstruction expects exactly one source account");
    }

    return await program.methods
      .sweepTokenAccounts(crunchName)
      .accounts({
        signer: signer,
        usdcMint: config.usdcMint,
        sourceTokenAccount: sourceAccounts[0],
      })
      .instruction();
  }

  async function payoutMargin(crunchName: string): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();

    const foundationWalletAta = getAssociatedTokenAddressSync(
      config.usdcMint,
      config.foundationWallet,
      true
    );

    const burnWalletAta = getAssociatedTokenAddressSync(config.usdcMint, config.burnWallet, true);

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
    createCrunchInstruction,
    startCrunchInstruction,
    setupCrunchModels,
    endCrunchInstructions,
    checkpointPreparePrizes,
    checkpointCreate,
    getCheckpointsForStakingRewardProcessing,
    payoutMargin,
    depositRewardUsdcInstruction,
    drainUsdcFromCrunchInstruction,
    sweepTokenAccountsInstruction,
    getCrunch,
    createTokenAccounts,
    rescueFunds,
  };
};
