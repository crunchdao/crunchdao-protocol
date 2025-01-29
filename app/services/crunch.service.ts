import { AnchorProvider, BN, IdlAccounts, Program } from "@coral-xyz/anchor";
import { Keypair, PublicKey, Transaction } from "@solana/web3.js";
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  createTransferInstruction,
  getAssociatedTokenAddress,
  getOrCreateAssociatedTokenAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";

import { Coordinator } from "../../target/types/coordinator";
import log from "../utils/logging";
import { AccountWithAddress } from "./types";

type HardwareType = "GPU" | "CPU";

type DesiredState = "START" | "STOP";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
type CrunchAccount = IdlAccounts<Coordinator>["crunch"];
type CruncherAccount = IdlAccounts<Coordinator>["cruncher"];
type ModelAccount = IdlAccounts<Coordinator>["model"];
type CrunchModelsAccount = IdlAccounts<Coordinator>["crunchModels"];

type LeaderboardEntry =
  IdlAccounts<Coordinator>["leaderboard"]["entries"][number];
type Leaderboard = IdlAccounts<Coordinator>["leaderboard"];

type CrunchData = {
  name: string;
  description: string;
  payoutAmount: number;
};

export type CrunchService = {
  getCoordinatorConfig: () => Promise<CoordinatorConfig>;
  createCrunch: (crunchData: CrunchData) => Promise<CrunchAccount>;
  startCrunch: (crunchName: string) => Promise<string>;
  endCrunch: (crunchName: string) => Promise<string>;
  getCrunch: (crunchName: string) => Promise<AccountWithAddress<CrunchAccount>>;
  getModel: (
    cruncher: PublicKey,
    modelId: string
  ) => Promise<AccountWithAddress<ModelAccount>>;
  getCrunchModels: (
    crunch: PublicKey
  ) => Promise<AccountWithAddress<CrunchModelsAccount>>;
  getCruncher: (
    wallet: PublicKey
  ) => Promise<AccountWithAddress<CruncherAccount>>;
  createCruncher: (name: string) => Promise<string>;
  registerCruncher: (wallet: PublicKey, crunchName: string) => Promise<string>;
  addModel: (
    walletPublicKey: PublicKey,
    crunchName: string,
    modelName: string,
    submissionId: string,
    resourceId: string,
    id: string,
    hardwareType: HardwareType,
    desiredState: DesiredState,
    modelIndex?: number
  ) => Promise<string>;
  uploadLeaderboard: (
    crunchName: string,
    entries: LeaderboardEntry[]
  ) => Promise<string>;
  getLeaderboard: (
    crunchAddress: PublicKey
  ) => Promise<[PublicKey, Leaderboard]>;
  payoutRewards: (crunchName: string) => Promise<[number, number]>;
  payoutMargin: (
    crunchSlug: string,
    authorityKeypair: Keypair
  ) => Promise<string>;
  depositRewardUsdc: (crunchSlug: string, amount: number) => Promise<string>;
  withdrawUsdcFromCrunch: (
    crunchName: string,
    amount: number
  ) => Promise<string>;
};

type CrunchContext = {
  program: Program<Coordinator>;
  USDC_TOKEN: PublicKey;
  COORDINATOR_KEYPAIR: Keypair;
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
  const { program, USDC_TOKEN, COORDINATOR_KEYPAIR } = context;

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

  async function getCrunch(
    name: string
  ): Promise<AccountWithAddress<CrunchAccount>> {
    const address = getCrunchAddress(name);
    return {
      address,
      account: await program.account.crunch.fetch(address),
    };
  }

  async function getLeaderboard(
    crunchAddress: PublicKey
  ): Promise<[PublicKey, Leaderboard]> {
    const [leaderboardAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_LEADERBOARD), crunchAddress.toBuffer()],
      program.programId
    );
    return [
      leaderboardAddress,
      await program.account.leaderboard.fetch(leaderboardAddress),
    ];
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
        signer: COORDINATOR_KEYPAIR.publicKey,
        usdcMint: config.usdcMint,
      })
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    const crunchWithAddress = await getCrunch(crunchData.name);
    return crunchWithAddress.account;
  }

  async function getCruncher(
    wallet: PublicKey
  ): Promise<AccountWithAddress<CruncherAccount>> {
    const [cruncherAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCHER), wallet.toBuffer()],
      program.programId
    );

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
    crunchName: string
  ): Promise<
    [AccountWithAddress<CruncherAccount>, AccountWithAddress<CrunchAccount>]
  > {
    const cruncher = await getCruncher(wallet);
    const crunch = await getCrunch(crunchName);

    const cruncherKey = crunch.account.crunchers.find(
      (c) => cruncher.address.toBase58() == c.toBase58()
    );
    if (cruncherKey == undefined) {
      throw new CruncherNotRegisteredError(
        `Cruncher not registered with key ${wallet.toBase58()} for crunch ${crunchName}, register with the crunch first`
      );
    }
    return [cruncher, crunch];
  }

  async function getModel(
    cruncher: PublicKey,
    modelId: string
  ): Promise<AccountWithAddress<ModelAccount>> {
    const [crunncModelAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_MODEL), cruncher.toBuffer(), Buffer.from(modelId)],
      program.programId
    );
    const model = await program.account.model.fetch(crunncModelAddress);
    return {
      address: crunncModelAddress,
      account: model,
    };
  }

  async function getCrunchModels(
    crunch: PublicKey
  ): Promise<AccountWithAddress<CrunchModelsAccount>> {
    const [crunncModelAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCH_MODELS), crunch.toBuffer()],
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
    crunchName: string
  ): Promise<string> {
    const crunchWithAddress = await getCrunch(crunchName);

    await getCruncher(wallet);

    return await program.methods
      .registerCruncher()
      .accounts({
        crunch: crunchWithAddress.address,
      })
      .rpc();
  }

  async function addModel(
    walletPublicKey: PublicKey,
    crunchName: string,
    modelName: string,
    submissionId: string,
    resourceId: string,
    model_id: string,
    hardwareType: HardwareType,
    desiredState: DesiredState
  ): Promise<string> {
    const cruncherAndCrunch = await getRegisteredCruncher(
      walletPublicKey,
      crunchName
    );

    const cruncher = cruncherAndCrunch[0];
    const crunch = cruncherAndCrunch[1];

    log.info("addModel:: modelAddress", crunch.address, cruncher.address);

    return await program.methods
      .addModel(
        model_id,
        modelName,
        submissionId,
        resourceId,
        hardwareType,
        desiredState
      )
      .accounts({
        crunch: crunch.address,
        cruncher: cruncher.address,
      })
      .rpc();
  }

  async function depositRewardUsdc(
    crunchSlug: string,
    amount: number
  ): Promise<string> {
    log.info(
      "depositing usdc",
      crunchSlug,
      amount,
      COORDINATOR_KEYPAIR.publicKey.toBase58()
    );
    const fromAta = await getAssociatedTokenAddress(
      USDC_TOKEN,
      COORDINATOR_KEYPAIR.publicKey
    );

    const crunchWithAddress = await getCrunch(crunchSlug);

    const ix = createTransferInstruction(
      fromAta,
      crunchWithAddress.account.rewardVault,
      COORDINATOR_KEYPAIR.publicKey, // user must be the signer
      amount * 10 ** 6 // amount in smallest units (e.g. 100 USDC = 100_000_000 if decimals=6)
    );

    // send transaction with your user's Keypair as signer
    const provider = program.provider as AnchorProvider;
    if (!provider) {
      throw new Error("Provider is not set");
    }

    return await provider.sendAndConfirm(new Transaction().add(ix), [
      COORDINATOR_KEYPAIR,
    ]);
  }

  async function startCrunch(crunchSlug: string): Promise<string> {
    const crunchWithAddress = await getCrunch(crunchSlug);
    const config = await getCoordinatorConfig();

    const tx = await program.methods
      .startCrunch()
      .accounts({
        signer: COORDINATOR_KEYPAIR.publicKey,
        crunch: crunchWithAddress.address,
        usdcMint: config.usdcMint,
        rewardVault: crunchWithAddress.account.rewardVault,
      })
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    return tx;
  }

  async function endCrunch(crunchSlug: string): Promise<string> {
    const crunchAddress = getCrunchAddress(crunchSlug);

    const tx = await program.methods
      .endCrunch()
      .accounts({
        signer: COORDINATOR_KEYPAIR.publicKey,
        crunch: crunchAddress,
      })
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    return tx;
  }

  async function uploadLeaderboard(
    crunchSlug: string,
    entries: LeaderboardEntry[]
  ): Promise<string> {
    const crunchAddress = getCrunchAddress(crunchSlug);

    log.info("uploading leaderboard", crunchSlug, crunchAddress, entries);

    const tx = await program.methods
      .updateLeaderboard(entries)
      .accounts({
        signer: COORDINATOR_KEYPAIR.publicKey,
        crunch: crunchAddress,
      })
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    return tx;
  }

  async function payoutRewards(crunchName: string): Promise<[number, number]> {
    const crunchAddress = getCrunchAddress(crunchName);
    const [leaderboardAddress, leaderboard] =
      await getLeaderboard(crunchAddress);

    const payouts = leaderboard.entries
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
    const crunchWithAddress = await getCrunch(crunchName);

    let rewards_paidout = 0;
    for (const [i, payout] of payouts.entries()) {
      log.info("paying out leaderboard enrty", i, payout);

      // create a token account for the cruncher
      const cruncherTokenAccount = await getOrCreateAssociatedTokenAccount(
        program.provider.connection,
        COORDINATOR_KEYPAIR,
        USDC_TOKEN,
        payout.destination,
        false,
        undefined,
        undefined,
        TOKEN_PROGRAM_ID,
        ASSOCIATED_TOKEN_PROGRAM_ID
      );

      const tx = await program.methods
        .payoutReward(i)
        .accounts({
          signer: COORDINATOR_KEYPAIR.publicKey,
          crunch: crunchWithAddress.address,
          leaderboard: leaderboardAddress,
          usdcMint: config.usdcMint,
          cruncherWallet: payout.destination,
          cruncherWalletAta: cruncherTokenAccount.address,
          rewardVault: crunchWithAddress.account.rewardVault,
        })
        .signers([COORDINATOR_KEYPAIR])
        .rpc();

      log.info("paid out", payout.amount, payout.destination.toBase58(), tx);
      rewards_paidout += payout.amount;
    }

    return [rewards_paidout, payouts.length];
  }

  async function withdrawUsdcFromCrunch(
    crunchSlug: string,
    amount: number
  ): Promise<string> {
    const crunchWithAddress = await getCrunch(crunchSlug);
    const config = await getCoordinatorConfig();

    const fromAta = await getAssociatedTokenAddress(
      USDC_TOKEN,
      COORDINATOR_KEYPAIR.publicKey
    );

    const tx = await program.methods
      .withdrawUsdcFromCrunch(amount)
      .accounts({
        signer: COORDINATOR_KEYPAIR.publicKey,
        crunch: crunchWithAddress.address,
        usdcMint: config.usdcMint,
        rewardVault: crunchWithAddress.account.rewardVault,
        userAta: fromAta,
      })
      .signers([COORDINATOR_KEYPAIR])
      .rpc();

    return tx;
  }

  async function payoutMargin(
    crunchSlug: string,
    authorityKeypair: Keypair
  ): Promise<string> {
    const crunchWithAddress = await getCrunch(crunchSlug);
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

    const tx = await program.methods
      .payoutMargin()
      .accounts({
        signer: authorityKeypair.publicKey,
        crunch: crunchWithAddress.address,
        usdcMint: config.usdcMint,
        rewardVault: crunchWithAddress.account.rewardVault,
        foundationWalletAta: foundationWalletAta.address,
        burnWalletAta: burnWalletAta.address,
      })
      .signers([authorityKeypair])
      .rpc();

    return tx;
  }

  return {
    getCoordinatorConfig,
    createCrunch,
    createCruncher,
    registerCruncher,
    startCrunch,
    endCrunch,
    getCruncher,
    getModel,
    getCrunchModels,
    addModel,
    getCrunch,
    uploadLeaderboard,
    getLeaderboard,
    payoutRewards,
    payoutMargin,
    depositRewardUsdc,
    withdrawUsdcFromCrunch,
  };
};
