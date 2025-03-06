import {
  SystemProgram,
  Transaction,
  ComputeBudgetProgram,
} from "@solana/web3.js";
import { getSimulationComputeUnits } from "@solana-developers/helpers";

import { setupProgram } from "./spec.utils";

import { COORDINATOR_KEYPAIR, USDC_TOKEN } from "../app/constants_localnet";
import {
  getCoordinatorAddress,
  getCoordinatorConfig,
  getCoordinatorConfigAddress,
} from "../lib/services/coordinator.service";
import { requestAirdrop } from "../app/utils/utils";

describe("compute estimate", () => {
  let coordinatorProgram;

  beforeAll(async () => {
    coordinatorProgram = await setupProgram(COORDINATOR_KEYPAIR);

    const connection = coordinatorProgram.provider.connection;

    await requestAirdrop(connection, COORDINATOR_KEYPAIR.publicKey, 1);
  });

  it("should estimate the compute unit for a transaction", async () => {
    const name = "test coordinator";

    const coordinatorAddress = getCoordinatorAddress(
      coordinatorProgram,
      COORDINATOR_KEYPAIR.publicKey,
    );
    console.log("coordinatorAddress", coordinatorAddress.toBase58());
    console.log(
      "coordinatorConfig",
      await getCoordinatorConfig(coordinatorProgram),
    );
    const configAddress = getCoordinatorConfigAddress(coordinatorProgram);
    console.log("configAddress", configAddress);
    const simulation = await coordinatorProgram.methods
      .registerCoordinator(name)
      .simulate();
    console.log(simulation);
  });

  it("should do a raw estimate", async () => {
    const name = "test coordinator";
    const tx = await coordinatorProgram.methods
      .registerCoordinator(name)
      .transaction();

    const connection = coordinatorProgram.provider.connection;
    //console.log("instructions", tx.instructions);
    const estimate = await getSimulationComputeUnits(
      connection,
      tx.instructions,
      COORDINATOR_KEYPAIR.publicKey,
      [],
    );
    console.log("estimate", estimate);
    expect(estimate).toBeGreaterThan(0);

    await expect(async () => {
      const setComputeBudgetInstruction =
        ComputeBudgetProgram.setComputeUnitLimit({
          units: 1,
        });

      await coordinatorProgram.methods
        .registerCoordinator(name)
        .preInstructions([setComputeBudgetInstruction])
        .rpc();
    }).rejects.toThrow("Computational budget exceeded");

    const setComputeBudgetInstruction =
      ComputeBudgetProgram.setComputeUnitLimit({
        units: estimate * 1.1,
      });

    var txWithEnoughtBudget = await coordinatorProgram.methods
      .registerCoordinator(name)
      .preInstructions([setComputeBudgetInstruction])
      .rpc();

    console.log("tx", txWithEnoughtBudget);
  });
});
