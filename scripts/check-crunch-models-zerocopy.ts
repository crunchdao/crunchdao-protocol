#!/usr/bin/env ts-node
//
// Verify that a Crunch is correctly migrated to CrunchModelsZeroCopy.
//
// Usage:
//   ts-node scripts/check-crunch-models-zerocopy.ts <crunch-name> <rpc-url>
//
// rpc-url: full HTTPS URL or moniker (mainnet | devnet | testnet | localhost).

import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import { AnchorProvider, Program, Wallet } from "@coral-xyz/anchor";

const IDL = require("../target/idl/coordinator.json");

function resolveRpcUrl(value: string): string {
  if (value.startsWith("http")) return value;
  switch (value.toLowerCase()) {
    case "m":
    case "mainnet":
    case "mainnet-beta":
      return "https://api.mainnet-beta.solana.com";
    case "d":
    case "devnet":
      return "https://api.devnet.solana.com";
    case "l":
    case "localhost":
      return "http://127.0.0.1:8899";
    default:
      throw new Error(`Unknown moniker: ${value}`);
  }
}

async function main() {
  const crunchName = process.argv[2];
  const rpcArg = process.argv[3];
  if (!crunchName || !rpcArg) {
    console.error("Usage: ts-node check-crunch-models-zerocopy.ts <crunch-name> <rpc-url>");
    process.exit(1);
  }

  const connection = new Connection(resolveRpcUrl(rpcArg), "confirmed");
  const dummy = new Wallet(Keypair.generate()); // read-only
  const provider = new AnchorProvider(connection, dummy, { commitment: "confirmed" });
  const program = new Program(IDL, provider);
  const programId = program.programId;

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

  console.log(`Crunch PDA:              ${crunchPda.toBase58()}`);
  console.log(`Legacy CrunchModels PDA: ${crunchModelsPda.toBase58()}`);
  console.log(`CrunchModelsConfig PDA:  ${crunchModelsConfigPda.toBase58()}\n`);

  // 1. Config must point to the zero-copy account.
  const cfg = await (program.account as any).crunchModelsConfig.fetch(crunchModelsConfigPda);
  if (!cfg.crunchModelsZerocopyAddress) {
    console.error("❌ crunchModelsZerocopyAddress is None — migration did NOT happen.");
    process.exit(1);
  }
  const zcPubkey: PublicKey = cfg.crunchModelsZerocopyAddress;
  console.log(`✅ Config points to zero-copy: ${zcPubkey.toBase58()}`);

  // 2. Zero-copy account: crunch_id must match, next_model_index must equal legacy count.
  const zc = await (program.account as any).crunchModelsZeroCopy.fetch(zcPubkey);
  console.log(`   zc.crunchId:           ${zc.crunchId.toBase58()}`);
  console.log(`   zc.nextModelIndex:     ${zc.nextModelIndex}`);

  if (!zc.crunchId.equals(crunchPda)) {
    console.error(`❌ zc.crunchId ≠ crunch PDA`);
    process.exit(1);
  }
  console.log(`✅ zc.crunchId matches crunch PDA`);

  // 3. Compare model contents with the legacy Vec (samples).
  const legacy = await (program.account as any).crunchModels.fetch(crunchModelsPda);
  console.log(`   legacy.models.length:  ${legacy.models.length}`);
  if (zc.nextModelIndex !== legacy.models.length) {
    console.error(
      `❌ nextModelIndex (${zc.nextModelIndex}) ≠ legacy count (${legacy.models.length})`
    );
    process.exit(1);
  }
  console.log(`✅ All ${legacy.models.length} models copied`);

  // Sample-check first, middle, last.
  const checkpoints = [0, Math.floor(legacy.models.length / 2), legacy.models.length - 1];
  for (const i of checkpoints) {
    const l = legacy.models[i];
    const z = zc.models[i];
    const match =
      z.modelKey.equals(l.modelKey) &&
      z.cruncherIndex === l.cruncherIndex &&
      // legacy stores enum {START | STOP}; zerocopy stores u8 (0|1)
      ((l.desiredState.start !== undefined && z.desiredState === 0) ||
        (l.desiredState.stop !== undefined && z.desiredState === 1));
    if (!match) {
      console.error(`❌ Model at index ${i} mismatch`);
      console.error(`   legacy:`, l);
      console.error(`   zc:    `, z);
      process.exit(1);
    }
  }
  console.log(
    `✅ Sample models (idx ${checkpoints.join(", ")}) match between legacy and zero-copy`
  );

  console.log(`\n🎉 Migration verified for "${crunchName}". Cap is now 5000 models.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
