import * as anchor from "@coral-xyz/anchor";
import { IdlAccounts } from "@coral-xyz/anchor";
import { ASSOCIATED_TOKEN_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { Keypair, PublicKey, TransactionInstruction } from "@solana/web3.js";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";
import { Coordinator } from "@crunchdao/programs";
import { log, getConstantIntValue } from "../utils";
import { getOrCreateAssociatedTokenAccountWithWallet } from "./crunch-token";
import { CrunchAccount } from "../types";
import { getCoordinatorAddress, getCoordinatorCertificateAddress } from "../pdas";

const COORDINATOR_CONFIG_SEED = "config";

type CoordinatorConfig = IdlAccounts<Coordinator>["coordinatorConfig"];

export async function createCoordinatorConfig(
  coordinatorProgram: anchor.Program<Coordinator>,
  config: CoordinatorConfig
): Promise<string> {
  return await coordinatorProgram.methods.initConfig(config).rpc();
}

export async function proposeCoordinatorAuthority(
  coordinatorProgram: anchor.Program<Coordinator>,
  key: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods.proposeCoordinatorAuthority(key).rpc();
}

export async function proposeCoordinatorAuthorityInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  key: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .proposeCoordinatorAuthority(key)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function acceptCoordinatorAuthority(
  coordinatorProgram: anchor.Program<Coordinator>
): Promise<string> {
  return await coordinatorProgram.methods.acceptCoordinatorAuthority().rpc();
}

export async function acceptCoordinatorAuthorityInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .acceptCoordinatorAuthority()
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function getCrunchesForCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  coordinatorAddress: PublicKey
): Promise<Array<{ publicKey: PublicKey; account: CrunchAccount }>> {
  const crunches = await coordinatorProgram.account.crunch.all([
    {
      memcmp: {
        offset: 8, // Offset for the `coordinator` field in the Crunch data, it is the first field so only 8 bytes for the discriminator
        bytes: bs58.encode(Buffer.from(coordinatorAddress.toBuffer())), // coordinator: coordinatorAddress
      },
    },
  ]);
  return crunches;
}

export async function getCrunchesForCoordinatorWallet(
  coordinatorProgram: anchor.Program<Coordinator>,
  ownerWallet: PublicKey
): Promise<Array<{ publicKey: PublicKey; account: CrunchAccount }>> {
  const coordinatorAddress = getCoordinatorAddress(ownerWallet);
  return await getCrunchesForCoordinator(coordinatorProgram, coordinatorAddress);
}

export async function registerCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  name: string
): Promise<string | null> {
  const maxCoordinatorNameLength = getConstantIntValue(
    coordinatorProgram,
    "maxCoordinatorNameLength"
  );
  if (name.length > maxCoordinatorNameLength) {
    throw new Error(`Coordinator name can be maximal ${maxCoordinatorNameLength} characters`);
  }
  const coordinatorAddress = getCoordinatorAddress(coordinatorProgram.provider.wallet!.publicKey);
  const coordinatorAccount = await coordinatorProgram.account.coordinator.fetchNullable(
    coordinatorAddress
  );
  if (coordinatorAccount) {
    return null;
  }
  const hotkey = Keypair.generate().publicKey;
  log.info(`Generated hotkey for coordinator: ${hotkey.toBase58()}`);
  return await coordinatorProgram.methods.registerCoordinator(name, hotkey).rpc();
}

export async function registerCoordinatorInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  name: string,
  signer: PublicKey,
  hotkey?: PublicKey
): Promise<TransactionInstruction> {
  const maxCoordinatorNameLength = getConstantIntValue(
    coordinatorProgram,
    "maxCoordinatorNameLength"
  );
  if (name.length > maxCoordinatorNameLength) {
    throw new Error(`Coordinator name can be maximal ${maxCoordinatorNameLength} characters`);
  }
  const hotkeyToUse = hotkey || Keypair.generate().publicKey;
  return await coordinatorProgram.methods
    .registerCoordinator(name, hotkeyToUse)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function approveCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  coordinatorAuthorityPubkey: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods
    .approveCoordinator()
    .accounts({
      coordinatorAuthority: coordinatorAuthorityPubkey,
    })
    .rpc();
}

export async function approveCoordinatorInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  coordinatorAuthorityPubkey: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .approveCoordinator()
    .accounts({
      coordinatorAuthority: coordinatorAuthorityPubkey,
      signer: signer,
    })
    .instruction();
}

export async function rejectCoordinator(
  coordinatorProgram: anchor.Program<Coordinator>,
  coordinatorWalletPubkey: PublicKey
): Promise<string> {
  const coordinatorPubkey = getCoordinatorAddress(coordinatorWalletPubkey);
  const crunches = await getCrunchesForCoordinator(coordinatorProgram, coordinatorPubkey);
  log.info("found crunches for coordinator", crunches.length);

  const rejectCoordinatorInstruction = await coordinatorProgram.methods
    .rejectCoordinator()
    .accounts({
      coordinatorAuthority: coordinatorWalletPubkey,
    })
    .instruction();

  const tx = new anchor.web3.Transaction();

  tx.add(rejectCoordinatorInstruction);
  for (const crunch of crunches) {
    //not sure what the max amount of slash instructions I can add to a single tx
    log.info("Foundation takeover coordinator for crunch", crunch.account.name);
    const takeoverInstruction = await coordinatorProgram.methods
      .coordinatorFoundationTakeover(crunch.account.name)
      .instruction();
    tx.add(takeoverInstruction);
  }

  const wallet = coordinatorProgram.provider.wallet;
  if (!wallet) {
    throw new Error("Wallet is undefined in coordinatorProgram.provider");
  }
  if (!wallet.payer) {
    throw new Error("Wallet payer is undefined in coordinatorProgram.provider.wallet");
  }

  const txSignature = await anchor.web3.sendAndConfirmTransaction(
    coordinatorProgram.provider.connection,
    tx,
    [wallet.payer]
  );
  return txSignature;
}

export async function updateClaimExpirySeconds(
  coordinatorProgram: anchor.Program<Coordinator>,
  claimExpirySeconds: number
): Promise<string> {
  return await coordinatorProgram.methods.updateClaimExpirySeconds(claimExpirySeconds).rpc();
}

export async function updateClaimExpirySecondsInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  claimExpirySeconds: number,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .updateClaimExpirySeconds(claimExpirySeconds)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function updateBurnMarginPercentage(
  coordinatorProgram: anchor.Program<Coordinator>,
  burnMarginPercentage: number
): Promise<string> {
  return await coordinatorProgram.methods.updateBurnMarginPercentage(burnMarginPercentage).rpc();
}

export async function updateBurnMarginPercentageInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  burnMarginPercentage: number,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .updateBurnMarginPercentage(burnMarginPercentage)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function updateFoundationMarginPercentage(
  coordinatorProgram: anchor.Program<Coordinator>,
  foundationMarginPercentage: number
): Promise<string> {
  return await coordinatorProgram.methods
    .updateFoundationMarginPercentage(foundationMarginPercentage)
    .rpc();
}

export async function updateFoundationMarginPercentageInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  foundationMarginPercentage: number,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .updateFoundationMarginPercentage(foundationMarginPercentage)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function updateFoundationWallet(
  coordinatorProgram: anchor.Program<Coordinator>,
  foundationWallet: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods.updateFoundationWallet(foundationWallet).rpc();
}

export async function updateFoundationWalletInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  foundationWallet: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .updateFoundationWallet(foundationWallet)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function updateBurnWallet(
  coordinatorProgram: anchor.Program<Coordinator>,
  burnWallet: PublicKey
): Promise<string> {
  return await coordinatorProgram.methods.updateBurnWallet(burnWallet).rpc();
}

export async function updateBurnWalletInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  burnWallet: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .updateBurnWallet(burnWallet)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export const getCoordinator = async (program: anchor.Program<Coordinator>, ownerKey: PublicKey) => {
  const address = getCoordinatorAddress(ownerKey);
  log.debug("coordinatorAccount", address.toBase58());
  return await program.account.coordinator.fetch(address);
};

export const getCoordinatorConfigAddress = (program: anchor.Program<Coordinator>) => {
  return PublicKey.findProgramAddressSync(
    [Buffer.from(COORDINATOR_CONFIG_SEED)],
    program.programId
  )[0];
};

export const getCoordinatorConfig = async (program: anchor.Program<Coordinator>) => {
  const address = getCoordinatorConfigAddress(program);
  return await program.account.coordinatorConfig.fetch(address);
};

export const setupMarginATAs = async (program: anchor.Program<Coordinator>) => {
  const config = await getCoordinatorConfig(program);
  const wallet = program.provider.wallet;

  if (!wallet) {
    throw new Error("Wallet is undefined in program.provider");
  }

  const foundationWalletAta = await getOrCreateAssociatedTokenAccountWithWallet(
    program,
    wallet.publicKey,
    config.usdcMint,
    config.foundationWallet,
    true,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );

  log.info("foundationWalletAta", foundationWalletAta.address.toBase58());

  const burnWalletAta = await getOrCreateAssociatedTokenAccountWithWallet(
    program,
    wallet.publicKey,
    config.usdcMint,
    config.burnWallet,
    true,
    TOKEN_PROGRAM_ID,
    ASSOCIATED_TOKEN_PROGRAM_ID
  );
  log.info("burnWalletAta", burnWalletAta.address.toBase58());
};

export const getActiveCoordinator = async (program: anchor.Program<Coordinator>) => {
  return await program.account.coordinator.all([
    {
      memcmp: {
        offset: 8, // Offset for the `status` field in the coordinator data
        bytes: bs58.encode([1]), // Active status as a single byte
      },
    },
  ]);
};

export const getAllCoordinators = async (program: anchor.Program<Coordinator>) => {
  return await program.account.coordinator.all();
};

export async function createHotkeyForCruncherInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  cruncherAddress: PublicKey,
  hotkey: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .createHotkeyForCruncher(hotkey)
    .accounts({
      signer: signer,
      cruncher: cruncherAddress,
    })
    .instruction();
}

export const getAllCrunchers = async (program: anchor.Program<Coordinator>) => {
  return await program.account.cruncher.all();
};

export async function createHotkeyForCoordinatorInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  coordinatorAddress: PublicKey,
  hotkey: PublicKey,
  signer: PublicKey
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .createHotkeyForCoordinator(hotkey)
    .accounts({
      signer: signer,
      coordinator: coordinatorAddress,
    })
    .instruction();
}

// ============================================================
// Coordinator Certificate
// ============================================================

export async function setCoordinatorCertificateInstruction(
  coordinatorProgram: anchor.Program<Coordinator>,
  signer: PublicKey,
  certHash: number[],
  slot: number
): Promise<TransactionInstruction> {
  return await coordinatorProgram.methods
    .setCoordinatorCertificate(certHash, slot)
    .accounts({
      signer: signer,
    })
    .instruction();
}

export async function setCoordinatorCertificate(
  coordinatorProgram: anchor.Program<Coordinator>,
  certHash: number[],
  slot: number
): Promise<string> {
  return await coordinatorProgram.methods.setCoordinatorCertificate(certHash, slot).rpc();
}

export async function getCoordinatorCertificate(
  coordinatorProgram: anchor.Program<Coordinator>,
  ownerWallet: PublicKey
) {
  const address = getCoordinatorCertificateAddress(ownerWallet);
  return await coordinatorProgram.account.coordinatorCertificate.fetchNullable(address);
}

export async function getCoordinatorCertificateAddress_fromProgram(
  ownerWallet: PublicKey
): Promise<PublicKey> {
  return getCoordinatorCertificateAddress(ownerWallet);
}
