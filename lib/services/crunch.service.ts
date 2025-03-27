import { AnchorProvider, BN, IdlAccounts, Program } from "@coral-xyz/anchor";

import { Keypair, PublicKey, Transaction, TransactionInstruction } from "@solana/web3.js";

import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createTransferInstruction,
  getAccount,
  getAssociatedTokenAddress,
  getAssociatedTokenAddressSync,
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
  ModelAccount,
} from "./crunch.account.service";

export type HardwareType = "GPU" | "CPU";
export type DesiredState = "START" | "STOP";

type PayoutCheckpoint = IdlAccounts<Coordinator>["checkpoint"];

const PAYOUT_BATCH_SIZE = 10;

import { AccountWithAddress, Prize } from "./types";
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
  checkpointInitialize: (crunchName: string, prizes: Prize[]) => Promise<string>;
  getCheckpointsForStakingRewardProcessing: (limit: number) => Promise<PayoutCheckpoint[]>;
  payoutMargin: (crunchName: string) => Promise<string>;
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
    const endCrunchTx = await program.methods.endCrunch(crunchName).rpc();
    const payoutMarginTx = await payoutMargin(crunchName);
    return endCrunchTx;
  }

  const getModelMap = async () => {
    const allModels = await program.account.model.all();
    //create a map of modelId to modelKey
    const modelIdToModelKey = new Map<string, AccountWithAddress<ModelAccount>>();
    allModels.forEach((model) => {
      modelIdToModelKey.set(model.account.id, {
        account: model.account,
        address: model.publicKey,
      });
    });
    return modelIdToModelKey;
  };

  async function checkpointInitialize(crunchName: string, prizes: Prize[]): Promise<string> {
    const coordinatorAddress = crunchAccountService.getCoordinatorAddress(WALLET_PUBLIC_KEY);
    const crunchAddress = crunchAccountService.getCrunchAddress(coordinatorAddress, crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    const config = await crunchAccountService.getCoordinatorConfig();

    const lastCheckpointIndex = crunch.lastPayoutCheckpointIndex;

    //there is no direct access from modelId to modelKey, so we need to iterate over all models
    //TODO find a better way to do this
    const modelIdToModelKey = await getModelMap();

    log.info(
      "payoutCheckpointInitialize::",
      lastCheckpointIndex,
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

    //initialize the token accounts for all crunchers that are in the prizes
    //do it here because then the coordinator will pay for the account creation
    prizes.forEach(async (prize) => {
      const modelWithAddress = modelIdToModelKey.get(prize.model);

      const cruncherAddress = modelWithAddress.account.owner;
      const cruncher = await program.account.cruncher.fetch(cruncherAddress);
      const cruncherTokenAccount = await getOrCreateAssociatedTokenAccountWithWallet(
        program,
        WALLET_PUBLIC_KEY,
        config.usdcMint,
        cruncher.wallet,
        true,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      );

      log.info(
        "payoutCheckpointInitialize::cruncherTokenAccount created token account",
        cruncherTokenAccount.address.toBase58(),
        cruncherAddress.toBase58(),
        USDC_TOKEN.toBase58()
      );
    });

    const onChainPrizes = prizes.map((prize) => {
      log.info("payoutCheckpointInitialize::prize", prize);

      const modelWithAddress = modelIdToModelKey.get(prize.model);
      if (modelWithAddress == undefined) {
        throw new Error(`Model address not found for modelId ${prize.model}`);
      }

      log.info("payoutCheckpointInitialize::modelAddress", modelWithAddress.address.toBase58());
      const cruncher_index = crunchAccountService.getCruncherIndexInCrunch(
        crunch,
        modelWithAddress.account.owner
      );

      if (cruncher_index == -1) {
        throw new Error(`Cruncher not found for modelId ${prize.model}`);
      }
      return {
        prize: usdcInLowestDenomination(prize.prize),
        cruncherIndex: cruncher_index,
      };
    });

    //group the prizes by cruncherIndex and sum the prize amounts
    const prizesSummedByCruncherIndex = onChainPrizes.reduce(
      (acc, prize) => {
        acc[prize.cruncherIndex] = (acc[prize.cruncherIndex] || 0) + prize.prize;
        return acc;
      },
      {} as Record<number, number>
    );

    const onChainPrizesWithSummedAmounts = Object.entries(prizesSummedByCruncherIndex).map(
      ([cruncherIndex, prize]) => ({
        prize: new BN(prize),
        cruncherIndex: parseInt(cruncherIndex),
      })
    );

    if (onChainPrizesWithSummedAmounts.length > prizes.length) {
      //grouping did not work, so we need to use the original prizes
      throw new Error(
        `Number of on-chain prizes does not match number of prizes: ${onChainPrizesWithSummedAmounts.length} != ${prizes.length}`
      );
    }

    log.info(
      "payoutCheckpointInitialize::creating checkpoint len prizes = ",
      onChainPrizesWithSummedAmounts.length
    );
    log.info(
      "payoutCheckpointInitialize::creating checkpoint with prizes = ",
      onChainPrizesWithSummedAmounts
    );

    const tx = await program.methods
      .checkpointInitialize(
        crunchName,
        (lastCheckpointIndex + 1).toString(),
        onChainPrizesWithSummedAmounts
      )
      .rpc();

    return tx;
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
    const coordinatorAddress = crunchAccountService.getCoordinatorAddress(WALLET_PUBLIC_KEY);
    const crunchAddress = crunchAccountService.getCrunchAddress(coordinatorAddress, crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const vaultAddress = crunch.rewardVault;
    const vaultAccount = await getAccount(program.provider.connection, vaultAddress);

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
    startCrunch,
    endCrunch,
    checkpointInitialize,
    getCheckpointsForStakingRewardProcessing,
    payoutMargin,
    depositRewardUsdc,
    drainUsdcFromCrunch,
  };
};
