#!/usr/bin/env ts-node
//
// Migrate a Crunch from legacy CrunchModels (Vec, cap 290) to CrunchModelsZeroCopy
// (array, cap 5000) — Squads multisig flow.
//
// Phase 1 (signed locally): SystemProgram.createAccount allocates the zero-copy
//   account owned by the coordinator program. The proposer wallet pays the rent.
// Phase 2 (Squads proposal): setupCrunchModelsZerocopy is proposed to the multisig.
//   Once approved & executed by the vault, models are copied from the legacy Vec
//   into the zero-copy array and routing flips automatically for all future upserts.
//
// Usage:
//   ts-node scripts/migrate-crunch-models-zerocopy.ts <crunch-name> <multisig-address> [network] [keypair-path]
//
// network: mainnet | devnet | localhost (default: devnet)
// keypair-path defaults to ~/.config/solana/id.json
//
// The keypair must be a Squads member with proposal permission, and have ~1.4 SOL
// to cover the zero-copy account rent.

import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  Transaction,
} from "@solana/web3.js";
import { AnchorProvider, Program, Wallet } from "@coral-xyz/anchor";
import { MultisigService } from "@crunchdao/sdk";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";

const IDL = require("../target/idl/coordinator.json");

const CRUNCH_MODELS_ZEROCOPY_SPACE = 200_000;

async function main() {
  const crunchName = process.argv[2];
  const multisigAddressStr = process.argv[3];
  const keypairPath =
    process.argv[4] || path.join(os.homedir(), ".config/solana/id-mainnet.json");
  const network = process.argv[5] || "mainnet";

  if (!crunchName || !multisigAddressStr) {
    console.error(
      "Usage: ts-node migrate-crunch-models-zerocopy.ts <crunch-name> <multisig-address> [network] [keypair-path]"
    );
    process.exit(1);
  }

  const rpcUrl = network.startsWith("http")
    ? network
    : network === "mainnet"
      ? "https://api.mainnet-beta.solana.com"
      : network === "devnet"
        ? "https://api.devnet.solana.com"
        : "http://127.0.0.1:8899";

  const connection = new Connection(rpcUrl, {
    commitment: "confirmed",
    confirmTransactionInitialTimeout: 120_000,
  });

  const secret = JSON.parse(fs.readFileSync(keypairPath, "utf8"));
  const proposer = Keypair.fromSecretKey(Uint8Array.from(secret));
  const wallet = new Wallet(proposer);
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  const program = new Program(IDL, provider);
  const programId = program.programId;

  const multisigPda = new PublicKey(multisigAddressStr);
  const multisigService = new MultisigService(connection, multisigPda, wallet);
  const vaultPda = multisigService.getVaultPDA();

  const [crunchPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("crunch"), Buffer.from(crunchName)],
    programId
  );
  const [crunchModelsPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("crunch_models"), crunchPda.toBuffer()],
    programId
  );
  const [crunchModelsConfigPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("crunch_models_config"), crunchPda.toBuffer()],
    programId
  );

  console.log(`Network:                 ${network} (${rpcUrl})`);
  console.log(`Proposer (local signer): ${proposer.publicKey.toBase58()}`);
  console.log(`Multisig PDA:            ${multisigPda.toBase58()}`);
  console.log(`Vault PDA (= signer):    ${vaultPda.toBase58()}`);
  console.log(`Crunch name:             ${crunchName}`);
  console.log(`Crunch PDA:              ${crunchPda.toBase58()}`);
  console.log(`Legacy CrunchModels PDA: ${crunchModelsPda.toBase58()}`);
  console.log(`CrunchModelsConfig PDA:  ${crunchModelsConfigPda.toBase58()}`);

  // Sanity check: coordinator authority must be the vault.
  const crunchAccount = await (program.account as any).crunch.fetch(crunchPda);
  const coordinatorPda = crunchAccount.coordinator;
  const coordinatorAccount = await (program.account as any).coordinator.fetch(coordinatorPda);

  if (!coordinatorAccount.owner.equals(vaultPda)) {
    console.error(
      `\nAborting: crunch.coordinator = ${coordinatorAccount.owner.toBase58()} ≠ vault ${vaultPda.toBase58()}`
    );
    process.exit(1);
  }

  // Abort if already migrated.
  const cfgInfo = await connection.getAccountInfo(crunchModelsConfigPda);
  if (cfgInfo) {
    const cfg = await (program.account as any).crunchModelsConfig.fetch(
      crunchModelsConfigPda
    );
    if (cfg.crunchModelsZerocopyAddress) {
      console.error(
        `\nAborting: zero-copy already set up at ${cfg.crunchModelsZerocopyAddress.toBase58()}`
      );
      process.exit(1);
    }
  }

  const legacy = await (program.account as any).crunchModels.fetch(crunchModelsPda);
  console.log(`Legacy model count:      ${legacy.models.length}  →  will be copied on execute`);

  // ─── Phase 1: allocate the zero-copy account locally ────────────────────────
  const zeroCopyKp = Keypair.generate();
  const backupPath = path.resolve(
    `./.zero-copy-keypair-${crunchName}-${zeroCopyKp.publicKey.toBase58().slice(0, 8)}.json`
  );
  fs.writeFileSync(backupPath, JSON.stringify(Array.from(zeroCopyKp.secretKey)));
  console.log(`\nZero-copy account:       ${zeroCopyKp.publicKey.toBase58()}`);
  console.log(`Keypair backup saved to: ${backupPath}`);
  console.log(`   (keep it until the Squads proposal is executed — needed if phase 2 needs replay)`);

  const lamports = await connection.getMinimumBalanceForRentExemption(
    CRUNCH_MODELS_ZEROCOPY_SPACE
  );
  console.log(`Rent (lamports):         ${lamports}  (≈ ${(lamports / 1e9).toFixed(3)} SOL)`);

  const proposerBalance = await connection.getBalance(proposer.publicKey);
  if (proposerBalance < lamports + 10_000_000) {
    console.error(
      `\nAborting: proposer balance ${proposerBalance / 1e9} SOL < required ${(lamports + 10_000_000) / 1e9} SOL`
    );
    process.exit(1);
  }

  console.log(`\n── Phase 1: sending createAccount locally...`);
  const createAccountIx = SystemProgram.createAccount({
    fromPubkey: proposer.publicKey,
    newAccountPubkey: zeroCopyKp.publicKey,
    lamports,
    space: CRUNCH_MODELS_ZEROCOPY_SPACE,
    programId,
  });
  const phase1Tx = new Transaction().add(createAccountIx);
  const phase1Sig = await provider.sendAndConfirm(phase1Tx, [zeroCopyKp]);
  console.log(`✅ Phase 1 done. Signature: ${phase1Sig}`);

  // ─── Phase 2: propose setupCrunchModelsZerocopy through Squads ─────────────
  console.log(`\n── Phase 2: proposing setupCrunchModelsZerocopy to Squads...`);
  const setupIx = await program.methods
    .setupCrunchModelsZerocopy(crunchName)
    .accountsPartial({
      signer: vaultPda, // vault is the on-chain signer when the proposal executes
      crunch: crunchPda,
      crunchModelsConfig: crunchModelsConfigPda,
      crunchModels: crunchModelsPda,
      crunchModelsZeroCopy: zeroCopyKp.publicKey,
      systemProgram: SystemProgram.programId,
    })
    .instruction();

  const memo = `migrate-crunch-models-zerocopy:${crunchName}`;
  const result = await multisigService.proposeTransaction([setupIx], memo, 0, {
    createProposal: true,
  });

  console.log(`✅ Proposal created.`);
  console.log(`   Transaction index: ${result.transactionIndex}`);
  console.log(`   Squads URL:        ${result.proposalUrl}`);
  console.log(`   Signature:         ${result.signature}`);
  console.log(
    `\nNext: vote & execute the proposal in Squads. After execution:` +
      `\n  - models are copied into ${zeroCopyKp.publicKey.toBase58()}` +
      `\n  - upsert_model routes automatically to zero-copy (cap 5000)` +
      `\n  - you can delete ${backupPath}`
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
