import { AnchorProvider, IdlAccounts, Program } from "@coral-xyz/anchor";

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

export type HardwareType = "GPU" | "CPU";

export type DesiredState = "START" | "STOP";

export type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
export type CrunchAccount = IdlAccounts<Coordinator>["crunch"];
export type CruncherAccount = IdlAccounts<Coordinator>["cruncher"];
export type ModelAccount = IdlAccounts<Coordinator>["model"];
export type CrunchModelsAccount = IdlAccounts<Coordinator>["crunchModels"];

type LeaderboardEntry =
  IdlAccounts<Coordinator>["leaderboard"]["entries"][number];
type Leaderboard = IdlAccounts<Coordinator>["leaderboard"];

type CrunchData = {
  name: string;
  description: string;
  payoutAmount: number;
};

export type CrunchService = {
  getProgram: () => Program<Coordinator>;
  getCoordinatorConfig: () => Promise<CoordinatorConfig>;
  getCrunchAddress: (name: string) => PublicKey;
  getCruncherAddress: (wallet: PublicKey) => PublicKey;
  createCrunch: (crunchData: CrunchData) => Promise<CrunchAccount>;
  getCrunch: (crunchAddress: PublicKey) => Promise<CrunchAccount>;
  startCrunch: (crunchAddress: PublicKey) => Promise<string>;
  endCrunch: (crunchAddress: PublicKey) => Promise<string>;
  getModel: (
    cruncher: PublicKey,
    modelId: string
  ) => Promise<AccountWithAddress<ModelAccount>>;
  updateModel: (
    walletPublicKey: PublicKey,
    crunchAddress: PublicKey,
    modelId: string,
    resourceId: string | null,
    submissionId: string | null,
    desiredState: DesiredState | null
  ) => Promise<string>;
  getCrunchModels: (
    crunch: PublicKey
  ) => Promise<AccountWithAddress<CrunchModelsAccount>>;
  getCruncher: (
    wallet: PublicKey
  ) => Promise<AccountWithAddress<CruncherAccount>>;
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
  getLeaderboard: (
    crunchAddress: PublicKey
  ) => Promise<AccountWithAddress<Leaderboard>>;
  payoutRewards: (crunchAddress: PublicKey) => Promise<[number, number]>;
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

const SEED_CONFIG = "config";
const SEED_CRUNCH = "crunch";
const SEED_LEADERBOARD = "leaderboard";
const SEED_CRUNCHER = "cruncher";
const SEED_MODEL = "model";
const SEED_CRUNCH_MODELS = "crunch_models";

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

  const WALLET_PUBLIC_KEY = (program.provider as AnchorProvider).wallet
    .publicKey;

  const getProgram = () => program;

  const getCoordinatorConfig = async () => {
    const [configAccount] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CONFIG)],
      program.programId
    );
    return await program.account.coordinatorConfig.fetch(configAccount);
  };

  function getCrunchAddress(name: string): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCH), Buffer.from(name)],
      program.programId
    )[0];
  }

  async function getCrunch(crunchAddress: PublicKey): Promise<CrunchAccount> {
    return await program.account.crunch.fetch(crunchAddress);
  }

  async function getLeaderboard(
    crunchAddress: PublicKey
  ): Promise<AccountWithAddress<Leaderboard>> {
    const [leaderboardAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_LEADERBOARD), crunchAddress.toBuffer()],
      program.programId
    );
    return {
      address: leaderboardAddress,
      account: await program.account.leaderboard.fetch(leaderboardAddress),
    };
  }

  async function createCrunch(crunchData: CrunchData): Promise<CrunchAccount> {
    const config = await getCoordinatorConfig();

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

    const crunchAddress = getCrunchAddress(crunchData.name);
    return await getCrunch(crunchAddress);
  }

  function getCruncherAddress(wallet: PublicKey): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCHER), wallet.toBuffer()],
      program.programId
    )[0];
  }

  async function getCruncher(
    wallet: PublicKey
  ): Promise<AccountWithAddress<CruncherAccount>> {
    const cruncherAddress = getCruncherAddress(wallet);

    try {
      const cruncher = await program.account.cruncher.fetch(cruncherAddress);
      return {
        address: cruncherAddress,
        account: cruncher,
      };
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
    const crunch = await getCrunch(crunchAddress);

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

  async function getModel(
    cruncher: PublicKey,
    modelId: string
  ): Promise<AccountWithAddress<ModelAccount>> {
    const [crunchModelAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_MODEL), cruncher.toBuffer(), Buffer.from(modelId)],
      program.programId
    );
    const model = await program.account.model.fetch(crunchModelAddress);
    return {
      address: crunchModelAddress,
      account: model,
    };
  }

  async function getCrunchModels(
    crunchAddress: PublicKey
  ): Promise<AccountWithAddress<CrunchModelsAccount>> {
    const [crunncModelAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCH_MODELS), crunchAddress.toBuffer()],
      program.programId
    );
    log.info("fetching model from Address", crunncModelAddress.toBase58());
    const crunchModels =
      await program.account.crunchModels.fetch(crunncModelAddress);
    return {
      address: crunncModelAddress,
      account: crunchModels,
    };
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

    const crunch = await getCrunch(crunchAddress);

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
    const config = await getCoordinatorConfig();
    const crunch = await getCrunch(crunchAddress);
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

  async function payoutRewards(
    crunchAddress: PublicKey
  ): Promise<[number, number]> {
    const leaderBoardWithAddress = await getLeaderboard(crunchAddress);

    const payouts = leaderBoardWithAddress.account.entries
      .filter((entry) => entry.paidout === false)
      .map((entry) => ({
        amount: entry.points,
        destination: entry.cruncher,
      }));

    const total_rewards_to_payout = payouts.reduce(
      (acc, payout) => acc + payout.amount,
      0
    );
    if (total_rewards_to_payout == 0) {
      return [0, 0];
    }

    log.info("paying out number of payouts", payouts.length);
    const config = await getCoordinatorConfig();
    const crunch = await getCrunch(crunchAddress);

    let rewards_paidout = 0;
    for (const [i, payout] of payouts.entries()) {
      log.info("paying out leaderboard enrty", i, payout);

      // create a token account for the cruncher
      const cruncherTokenAccount =
        await getOrCreateAssociatedTokenAccountWithWallet(
          USDC_TOKEN,
          payout.destination,
          false,
          TOKEN_PROGRAM_ID,
          ASSOCIATED_TOKEN_PROGRAM_ID
        );

      const tx = await program.methods
        .payoutReward(i)
        .accounts({
          crunch: crunchAddress,
          leaderboard: leaderBoardWithAddress.address,
          usdcMint: config.usdcMint,
          cruncherWallet: payout.destination,
          cruncherWalletAta: cruncherTokenAccount.address,
          rewardVault: crunch.rewardVault,
        })
        .rpc();

      log.info("paid out", payout.amount, payout.destination.toBase58(), tx);
      rewards_paidout += payout.amount;
    }

    return [rewards_paidout, payouts.length];
  }

  async function withdrawUsdcFromCrunch(
    crunchAddress: PublicKey,
    amount: number
  ): Promise<string> {
    const config = await getCoordinatorConfig();

    const fromAta = await getAssociatedTokenAddress(
      USDC_TOKEN,
      WALLET_PUBLIC_KEY
    );

    const crunch = await getCrunch(crunchAddress);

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
    const config = await getCoordinatorConfig();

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

    const crunch = await getCrunch(crunchAddress);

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
    getCoordinatorConfig,
    getCrunchAddress,
    getCruncherAddress,
    createCrunch,
    createCruncher,
    registerCruncher,
    startCrunch,
    endCrunch,
    getCruncher,
    getModel,
    getCrunchModels,
    addModel,
    updateModel,
    getCrunch,
    uploadLeaderboard,
    getLeaderboard,
    payoutRewards,
    payoutMargin,
    depositRewardUsdc,
    withdrawUsdcFromCrunch,
  };
};
