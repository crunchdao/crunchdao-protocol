import {
  SystemProgram,
  Transaction,
  ComputeBudgetProgram,
} from "@solana/web3.js";
import { getSimulationComputeUnits } from "@solana-developers/helpers";

import { setupProgram } from "./spec.utils";

import {
  COORDINATOR_KEYPAIR,
  AUTHORITY_KEYPAIR,
  USDC_TOKEN,
} from "../app/constants_localnet";
import {
  getCoordinatorAddress,
  getCoordinatorConfig,
  getCoordinatorConfigAddress,
} from "../lib/services/coordinator.service";
import { requestAirdrop } from "../app/utils/utils";
import assert from "assert";

describe("remote backend payer", () => {
  let coordinatorProgram;

  beforeAll(async () => {
    coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR);

    const connection = coordinatorProgram.provider.connection;

    //await requestAirdrop(connection, COORDINATOR_KEYPAIR.publicKey, 1);
  });

  it("should pay with a wallet on the backend and sign with the FE wallet", async () => {
    const name = "test coordinator";
    const authority = AUTHORITY_KEYPAIR.publicKey;
    const istrx = await coordinatorProgram.methods
      .registerCoordinator(name)
      .accounts({
        authority: authority,
      })
      .instruction();

    const provider = coordinatorProgram.provider;
    const { blockhash } = await provider.connection.getLatestBlockhash();

    const txIn = new Transaction().add(istrx);
    txIn.recentBlockhash = blockhash;
    txIn.feePayer = COORDINATOR_KEYPAIR.publicKey;

    console.log("txIn", txIn);
    const wireTransaction = txIn.serialize({
      requireAllSignatures: false, // Allows unsigned transactions to be serialized
      verifySignatures: false,
    });

    console.log("wireTransaction", wireTransaction.toString("base64"));

    const response = await fetch("http://localhost:3000/transactions/sign-tx", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction: wireTransaction.toString("base64"),
      }),
    });

    const data = (await response.json()) as { signedTransaction: string };
    console.log("data", data);

    const txOut = Transaction.from(
      Buffer.from(data.signedTransaction, "base64"),
    );

    assert(txOut.signatures.length === 2);

    txOut.recentBlockhash = blockhash;
    console.log(
      "signing with coordinator",
      COORDINATOR_KEYPAIR.publicKey.toBase58(),
    );
    txOut.partialSign(COORDINATOR_KEYPAIR);
    console.log("txOut", txOut);

    const txHash = await provider.sendAndConfirm(txOut);
    console.log("txHash", txHash);
  });
});
