import { AnchorProvider, Program, Wallet } from "@coral-xyz/anchor";
import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  ComputeBudgetProgram,
} from "@solana/web3.js";
import * as fs from "fs";
import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";

const COORDINATOR_PROGRAM_ID = new PublicKey("CRGhjZGv6ttKt8AiqEZd2ZBW7Kp14zXUKjUykoR29LbN");
const CRUNCH_NAME = "bird-game";
const MODEL_ID = "stake-test-model-002";
const CRUNCH_SEED = "crunch";
const CRUNCHER_SEED = "cruncher";
const MODEL_SEED = "model";
const CRUNCH_MODELS_SEED = "crunch_models";
const CRUNCH_MODELS_CONFIG_SEED = "crunch_models_config";
const CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";

async function main() {
  const connection = new Connection("https://api.devnet.solana.com", "confirmed");

  const signerKeypair = Keypair.fromSecretKey(
    Uint8Array.from(JSON.parse(fs.readFileSync("./accounts/staker-dynamic.json", "utf-8")))
  );

  console.log("Signer:", signerKeypair.publicKey.toBase58());

  const wallet = new Wallet(signerKeypair);
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  const program = new Program(CoordinatorIDL as Coordinator, provider);

  const [crunchPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(CRUNCH_SEED), Buffer.from(CRUNCH_NAME)],
    COORDINATOR_PROGRAM_ID
  );

  const [cruncherPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(CRUNCHER_SEED), signerKeypair.publicKey.toBuffer()],
    COORDINATOR_PROGRAM_ID
  );

  const [modelPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(MODEL_SEED), cruncherPDA.toBuffer(), Buffer.from(MODEL_ID)],
    COORDINATOR_PROGRAM_ID
  );

  const [checkpointClaimRecordPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(CHECKPOINT_CLAIM_RECORD_SEED), crunchPDA.toBuffer(), cruncherPDA.toBuffer()],
    COORDINATOR_PROGRAM_ID
  );

  const [crunchModelsPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(CRUNCH_MODELS_SEED), crunchPDA.toBuffer()],
    COORDINATOR_PROGRAM_ID
  );

  const [crunchModelsConfigPDA] = PublicKey.findProgramAddressSync(
    [Buffer.from(CRUNCH_MODELS_CONFIG_SEED), crunchPDA.toBuffer()],
    COORDINATOR_PROGRAM_ID
  );

  console.log("Crunch:", crunchPDA.toBase58());
  console.log("Cruncher:", cruncherPDA.toBase58());
  console.log("Model:", modelPDA.toBase58());
  console.log("Crunch Models (old):", crunchModelsPDA.toBase58());

  // Add model to OLD crunch_models account (zerocopy is now reset to None)
  const tx = await program.methods
    .upsertModel(
      CRUNCH_NAME,
      MODEL_ID,
      "placeholder:signature789",
      "submission-001", // submission_id - required for new model
      "resource-001", // resource_id
      "CPU", // hardware_type - must be "CPU" or "GPU"
      "START", // desired_state - this triggers adding to crunch_models
      null // metadata
    )
    .accountsPartial({
      signer: signerKeypair.publicKey,
      payer: signerKeypair.publicKey,
      crunch: crunchPDA,
      cruncher: cruncherPDA,
      checkpointClaimRecord: checkpointClaimRecordPDA,
      model: modelPDA,
      crunchModels: crunchModelsPDA,
      crunchModelsZeroCopy: null,
      crunchModelsConfig: crunchModelsConfigPDA,
      systemProgram: SystemProgram.programId,
    })
    .preInstructions([ComputeBudgetProgram.setComputeUnitLimit({ units: 400_000 })])
    .rpc();

  console.log("Transaction:", tx);
  console.log("Model added to OLD crunch_models account!");
}

main().catch(console.error);
