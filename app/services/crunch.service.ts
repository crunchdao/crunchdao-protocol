import { AnchorProvider, IdlAccounts, Program } from "@coral-xyz/anchor";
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

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];
type CrunchAccount = IdlAccounts<Coordinator>["crunch"];
type CruncherAccount = IdlAccounts<Coordinator>["cruncher"];
type LeaderboardEntry =
  IdlAccounts<Coordinator>["leaderboard"]["entries"][number];
type Leaderboard = IdlAccounts<Coordinator>["leaderboard"];

type CrunchData = {
  slug: string;
  name: string;
  description: string;
  payoutAmount: number;
};

type CrunchWithAddress = {
  address: PublicKey;
  crunch: CrunchAccount;
};

type AccountWithAddress<T> = {
  address: PublicKey;
  account: T;
};

export type CrunchService = {
  getCoordinatorConfig: () => Promise<CoordinatorConfig>;
  createCrunch: (crunchData: CrunchData) => Promise<CrunchAccount>;
  startCrunch: (crunchSlug: string) => Promise<string>;
  endCrunch: (crunchSlug: string) => Promise<string>;
  getCrunch: (crunchSlug: string) => Promise<CrunchWithAddress>;
  getCruncher: (
    wallet: PublicKey
  ) => Promise<AccountWithAddress<CruncherAccount>>;
  registerCruncher: (crunchSlug: string, name: string) => Promise<string>;
  uploadLeaderboard: (
    crunchSlug: string,
    entries: LeaderboardEntry[]
  ) => Promise<string>;
  getLeaderboard: (crunchSlug: string) => Promise<[PublicKey, Leaderboard]>;
  payoutRewards: (crunchSlug: string) => Promise<[number, number]>;
  payoutMargin: (
    crunchSlug: string,
    authorityKeypair: Keypair
  ) => Promise<string>;
  depositRewardUsdc: (crunchSlug: string, amount: number) => Promise<string>;
  withdrawUsdcFromCrunch: (
    crunchSlug: string,
    amount: number
  ) => Promise<string>;
};

type CrunchContext = {
  program: Program<Coordinator>;
  USDC_TOKEN: PublicKey;
  COORDINATOR_KEYPAIR: Keypair;
};

const SEED_CONFIG = "config";
const SEED_LEADERBOARD = "leaderboard";
const SEED_CRUNCHER = "cruncher";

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

  function getCrunchAddress(slug: string): PublicKey {
    return PublicKey.findProgramAddressSync(
      [Buffer.from(slug)],
      program.programId
    )[0];
  }

  async function getCrunch(slug: string): Promise<CrunchWithAddress> {
    const address = getCrunchAddress(slug);
    return {
      address,
      crunch: await program.account.crunch.fetch(address),
    };
  }

  async function getLeaderboard(
    slug: string
  ): Promise<[PublicKey, Leaderboard]> {
    const [leaderboardAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from("leaderboard"), Buffer.from(slug)],
      program.programId
    );
    return [
      leaderboardAddress,
      await program.account.leaderboard.fetch(leaderboardAddress),
    ];
  }

  async function createCrunch(crunchData: CrunchData): Promise<CrunchAccount> {
    const crunchSlug = crunchData.slug;

    const config = await getCoordinatorConfig();

    await program.methods
      .createCrunch(
        crunchSlug,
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

    const crunchWithAddress = await getCrunch(crunchSlug);
    return crunchWithAddress.crunch;
  }

  async function getCruncher(
    wallet: PublicKey
  ): Promise<AccountWithAddress<CruncherAccount>> {
    const [cruncherAddress] = PublicKey.findProgramAddressSync(
      [Buffer.from(SEED_CRUNCHER), wallet.toBuffer()],
      program.programId
    );
    const cruncher = await program.account.cruncher.fetch(cruncherAddress);
    return {
      address: cruncherAddress,
      account: cruncher,
    };
  }

  async function registerCruncher(
    crunchSlug: string,
    name: string
  ): Promise<string> {
    const crunchWithAddress = await getCrunch(crunchSlug);

    const createCruncherTx = await program.methods.createCruncher(name).rpc();
    log.info("created cruncher in tx", createCruncherTx);

    const createRegisterTx = await program.methods
      .registerCruncher()
      .accounts({
        crunch: crunchWithAddress.address,
      })
      .rpc();
    log.info("registered cruncher in tx", createRegisterTx);

    return createRegisterTx;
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
      crunchWithAddress.crunch.rewardVault,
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
        rewardVault: crunchWithAddress.crunch.rewardVault,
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

  async function payoutRewards(crunchSlug: string): Promise<[number, number]> {
    const [leaderboardAddress, leaderboard] = await getLeaderboard(crunchSlug);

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
    const crunchWithAddress = await getCrunch(crunchSlug);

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
          rewardVault: crunchWithAddress.crunch.rewardVault,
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
        rewardVault: crunchWithAddress.crunch.rewardVault,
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
        rewardVault: crunchWithAddress.crunch.rewardVault,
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
    startCrunch,
    endCrunch,
    getCruncher,
    registerCruncher,
    getCrunch,
    uploadLeaderboard,
    getLeaderboard,
    payoutRewards,
    payoutMargin,
    depositRewardUsdc,
    withdrawUsdcFromCrunch,
  };
};
