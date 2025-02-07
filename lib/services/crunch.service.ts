import { AnchorProvider, BN, IdlAccounts, Program } from "@coral-xyz/anchor";

import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  Account,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountInstruction,
  createTransferInstruction,
  getAccount,
  getAssociatedTokenAddress,
  getOrCreateAssociatedTokenAccount,
  TOKEN_PROGRAM_ID,
  TokenAccountNotFoundError,
  TokenInvalidAccountOwnerError,
} from "@solana/spl-token";

import { Coordinator } from "../../target/types/coordinator";
import log from "../utils/logging";
import { AccountWithAddress } from "./types";
import {
  CrunchAccountService,
  CrunchAccountServiceWithContext,
  CruncherAccount,
} from "./crunch.account.service";
export type CrunchAccount = IdlAccounts<Coordinator>["crunch"];

export type HardwareType = "GPU" | "CPU";

export type DesiredState = "START" | "STOP";

type LeaderboardEntry =
  IdlAccounts<Coordinator>["leaderboard"]["entries"][number];
type Leaderboard = IdlAccounts<Coordinator>["leaderboard"];

import { Prize } from "./repository/types";

type CrunchData = {
  name: string;
  description: string;
  payoutAmount: number;
};

export type CrunchService = {
  getProgram: () => Program<Coordinator>;
  getAccountService: () => CrunchAccountService;

  createCrunch: (crunchData: CrunchData) => Promise<CrunchAccount>;
  startCrunch: (crunchAddress: PublicKey) => Promise<string>;
  endCrunch: (crunchAddress: PublicKey) => Promise<string>;
  updateModel: (
    walletPublicKey: PublicKey,
    crunchAddress: PublicKey,
    modelId: string,
    resourceId: string | null,
    submissionId: string | null,
    desiredState: DesiredState | null
  ) => Promise<string>;
  createCruncher: (name: string) => Promise<string>;
  registerCruncher: (
    wallet: PublicKey,
    crunchAddress: PublicKey
  ) => Promise<string>;
  addModel: (
    walletPublicKey: PublicKey,
    crunchAddress: PublicKey,
    modelId: string,
    modelName: string,
    submissionId: string,
    resourceId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
    modelIndex?: number
  ) => Promise<string>;
  uploadLeaderboard: (
    crunchAddress: PublicKey,
    entries: LeaderboardEntry[]
  ) => Promise<string>;
  payoutCheckpointInitialize: (
    crunchAddress: PublicKey,
    start: number,
    end: number,
    prizes: Prize[]
  ) => Promise<string>;
  payoutCheckpointUpdate: (
    crunchAddress: PublicKey,
    checkpointId: number
  ) => Promise<string>;
  payoutMargin: (
    crunchAddress: PublicKey,
    authorityKeypair: Keypair
  ) => Promise<string>;
  depositRewardUsdc: (
    crunchAddress: PublicKey,
    amount: number
  ) => Promise<string>;
  withdrawUsdcFromCrunch: (
    crunchAddress: PublicKey,
    amount: number
  ) => Promise<string>;
};

type CrunchContext = {
  program: Program<Coordinator>;
  USDC_TOKEN: PublicKey;
};

export class CruncherDoesNotExistError extends Error {
  constructor(message: string) {
    super(message); // Call the constructor of the base class `Error`
    this.name = "CruncherDoesNotExistError"; // Set the error name to your custom error class name
    // Set the prototype explicitly to maintain the correct prototype chain
    Object.setPrototypeOf(this, CruncherDoesNotExistError.prototype);
  }
}

export class CruncherNotRegisteredError extends Error {
  constructor(message: string) {
    super(message); // Call the constructor of the base class `Error`
    this.name = "CruncherNotRegisteredError"; // Set the error name to your custom error class name
    // Set the prototype explicitly to maintain the correct prototype chain
    Object.setPrototypeOf(this, CruncherNotRegisteredError.prototype);
  }
}

export const CrunchServiceWithContext = function (
  context: CrunchContext
): CrunchService {
  const { program, USDC_TOKEN } = context;

  const crunchAccountService = CrunchAccountServiceWithContext({
    program,
  });

  const WALLET_PUBLIC_KEY = (program.provider as AnchorProvider).wallet
    .publicKey;

  const getProgram = () => program;
  const getAccountService = () => crunchAccountService;
  async function createCrunch(crunchData: CrunchData): Promise<CrunchAccount> {
    const config = await crunchAccountService.getCoordinatorConfig();
    log.info("creating crunch", crunchData.name);
    await program.methods
      .createCrunch(
        crunchData.name,
        crunchData.description,
        crunchData.payoutAmount
      )
      .accounts({
        usdcMint: config.usdcMint,
      })
      .rpc();

    const crunchAddress = crunchAccountService.getCrunchAddress(
      crunchData.name
    );
    return await crunchAccountService.getCrunch(crunchAddress);
  }

  async function getCruncher(
    wallet: PublicKey
  ): Promise<AccountWithAddress<CruncherAccount>> {
    try {
      return await crunchAccountService.getCruncher(wallet);
    } catch (e) {
      log.error("cruncher not found", e);
      if (e instanceof Error && e.message.includes("Account does not exist")) {
        throw new CruncherDoesNotExistError(
          "Cruncher does not exist, create one first"
        );
      }
      throw e;
    }
  }

  async function getRegisteredCruncher(
    wallet: PublicKey,
    crunchAddress: PublicKey
  ): Promise<AccountWithAddress<CruncherAccount>> {
    const cruncher = await getCruncher(wallet);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const cruncherKey = crunch.crunchers.find(
      (c) => cruncher.address.toBase58() == c.toBase58()
    );
    if (cruncherKey == undefined) {
      throw new CruncherNotRegisteredError(
        `Cruncher not registered with key ${wallet.toBase58()} for crunch ${crunchAddress.toBase58()}, register with the crunch first`
      );
    }
    return cruncher;
  }

  async function createCruncher(name: string): Promise<string> {
    const createCruncherTx = await program.methods.createCruncher(name).rpc();
    log.info("created cruncher in tx", createCruncherTx);
    return createCruncherTx;
  }

  async function registerCruncher(
    wallet: PublicKey,
    crunchAddress: PublicKey
  ): Promise<string> {
    await getCruncher(wallet);

    return await program.methods
      .registerCruncher()
      .accounts({
        crunch: crunchAddress,
      })
      .rpc();
  }

  async function addModel(
    walletPublicKey: PublicKey,
    crunchAddress: PublicKey,
    modelId: string,
    modelName: string,
    submissionId: string,
    resourceId: string,
    hardwareType: HardwareType,
    desiredState: DesiredState
  ): Promise<string> {
    const cruncherWithAddress = await getRegisteredCruncher(
      walletPublicKey,
      crunchAddress
    );

    log.info(
      "addModel:: modelAddress",
      crunchAddress.toBase58(),
      cruncherWithAddress.address.toBase58()
    );

    return await program.methods
      .addModel(
        modelId,
        modelName,
        submissionId,
        resourceId,
        hardwareType,
        desiredState
      )
      .accounts({
        crunch: crunchAddress,
        cruncher: cruncherWithAddress.address,
      })
      .rpc();
  }

  async function updateModel(
    walletPublicKey: PublicKey,
    crunchAddress: PublicKey,
    modelId: string,
    resourceId: string | null,
    submissionId: string | null,
    desiredState: DesiredState | null
  ): Promise<string> {
    const cruncherWithAddress = await getRegisteredCruncher(
      walletPublicKey,
      crunchAddress
    );

    log.info(
      "addModel:: modelAddress",
      crunchAddress.toBase58(),
      cruncherWithAddress.address.toBase58()
    );

    log.info("updateModel:: ", modelId, resourceId, submissionId, desiredState);

    return await program.methods
      .updateModel(modelId, resourceId, submissionId, desiredState)
      .accounts({
        crunch: crunchAddress,
        cruncher: cruncherWithAddress.address,
      })
      .rpc();
  }

  async function depositRewardUsdc(
    crunchAddress: PublicKey,
    amount: number
  ): Promise<string> {
    log.info(
      "depositing usdc",
      crunchAddress.toBase58(),
      amount,
      WALLET_PUBLIC_KEY.toBase58()
    );
    const fromAta = await getAssociatedTokenAddress(
      USDC_TOKEN,
      WALLET_PUBLIC_KEY
    );

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const ix = createTransferInstruction(
      fromAta,
      crunch.rewardVault,
      WALLET_PUBLIC_KEY, // user must be the signer
      amount * 10 ** 6 // amount in smallest units (e.g. 100 USDC = 100_000_000 if decimals=6)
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
      (program.provider as AnchorProvider).wallet.publicKey.toBase58()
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

  async function uploadLeaderboard(
    crunchAddress: PublicKey,
    entries: LeaderboardEntry[]
  ): Promise<string> {
    log.info("uploading leaderboard", crunchAddress.toBase58(), entries);

    const tx = await program.methods
      .updateLeaderboard(entries)
      .accounts({
        crunch: crunchAddress,
      })
      .rpc();

    return tx;
  }

  async function getOrCreateAssociatedTokenAccountWithWallet(
    mint: PublicKey,
    owner: PublicKey,
    allowOwnerOffCurve: boolean,
    programId: PublicKey,
    associatedTokenProgramId: PublicKey
  ) {
    const connection = program.provider.connection;
    const associatedToken = await getAssociatedTokenAddress(
      mint,
      owner,
      allowOwnerOffCurve,
      programId,
      associatedTokenProgramId
    );

    let account: Account;
    try {
      account = await getAccount(connection, associatedToken);
    } catch (error: unknown) {
      if (
        error instanceof TokenAccountNotFoundError ||
        error instanceof TokenInvalidAccountOwnerError
      ) {
        try {
          const transaction = new Transaction().add(
            createAssociatedTokenAccountInstruction(
              WALLET_PUBLIC_KEY,
              associatedToken,
              owner,
              mint,
              programId,
              associatedTokenProgramId
            )
          );

          const blockhash = await connection.getLatestBlockhash();
          transaction.recentBlockhash = blockhash.blockhash;
          transaction.feePayer = WALLET_PUBLIC_KEY;

          const signed = await (
            program.provider as AnchorProvider
          ).wallet.signTransaction(transaction);
          const signature = await connection.sendRawTransaction(
            signed.serialize()
          );
        } catch (error: unknown) {}
        account = await getAccount(connection, associatedToken);
      } else {
        throw error;
      }
    }
    return account;
  }

  async function payoutCheckpointInitialize(
    crunchAddress: PublicKey,
    start: number,
    end: number,
    prizes: Prize[]
  ): Promise<string> {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const lastCheckpointIndex = crunch.lastPayoutCheckpointIndex;

    //there is no direct access from modelId to modelKey, so we need to iterate over all models
    //TODO find a better way to do this
    const allModels = await program.account.model.all();
    //create a map of modelId to modelKey
    const modelIdToModelKey = new Map<string, PublicKey>();
    allModels.forEach((model) => {
      modelIdToModelKey.set(model.account.id, model.publicKey);
    });

    log.info(
      "payoutCheckpointInitialize",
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

    const tx = await program.methods
      .payoutCheckpointInitialize(
        (lastCheckpointIndex + 1).toString(),
        new BN(start),
        new BN(end),
        prizes.map((prize) => ({
          prize: new BN(prize.prize),
          player: modelIdToModelKey[prize.player],
          externalId: prize.external_id,
        }))
      )
      .accounts({
        crunch: crunchAddress,
      })
      .rpc();

    return tx;
  }

  async function payoutCheckpointUpdate(
    crunchAddress: PublicKey,
    checkpointId: number
  ): Promise<string> {
    return "test";
  }

  /*async function payoutPrizes(crunchAddress: PublicKey): Promise<string> {
    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    //start a new payout checkpoint
    //get the last payout checkpoint
    //get the leaderboard
    //get the prizes
    //payout the prizes
    //update the payout checkpoint
    //return the tx hash
  }*/

  async function withdrawUsdcFromCrunch(
    crunchAddress: PublicKey,
    amount: number
  ): Promise<string> {
    const config = await crunchAccountService.getCoordinatorConfig();

    const fromAta = await getAssociatedTokenAddress(
      USDC_TOKEN,
      WALLET_PUBLIC_KEY
    );

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const tx = await program.methods
      .withdrawUsdcFromCrunch(amount)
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
    authorityKeypair: Keypair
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

    const crunch = await crunchAccountService.getCrunch(crunchAddress);

    const tx = await program.methods
      .payoutMargin()
      .accounts({
        signer: authorityKeypair.publicKey,
        crunch: crunchAddress,
        usdcMint: config.usdcMint,
        rewardVault: crunch.rewardVault,
        foundationWalletAta: foundationWalletAta.address,
        burnWalletAta: burnWalletAta.address,
      })
      .signers([authorityKeypair])
      .rpc();

    return tx;
  }

  return {
    getProgram,
    getAccountService,
    createCrunch,
    createCruncher,
    registerCruncher,
    startCrunch,
    endCrunch,
    addModel,
    updateModel,
    uploadLeaderboard,
    payoutCheckpointInitialize,
    payoutCheckpointUpdate,
    payoutMargin,
    depositRewardUsdc,
    withdrawUsdcFromCrunch,
  };
};
