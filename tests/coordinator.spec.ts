import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";

import { COORDINATOR_KEYPAIR, USDC_TOKEN } from "../app/constants_localnet";
import { loadKeypair } from "../app/utils/keys";
import { requestAirdrop } from "../app/utils/utils";
import log, { setLevel } from "../lib/utils/logging";

import { Coordinator } from "../target/types/coordinator";
import {
  approveCoordinator,
  registerCoordinator,
  getCoordinator,
  getCoordinatorAddress,
} from "../lib/services/coordinator.service";
import { setupProgram } from "./spec.utils";

// setLevel("debug");

// eslint-disable-next-line @typescript-eslint/no-require-imports
const IDL = require("../target/idl/coordinator.json");

const CONFIG_SEED = "config";

export const AUTHORITY_KEYPAIR = loadKeypair("./accounts/deploy-keypair.json");

const coordinatorAddress = new PublicKey(IDL.address);

const getConfig = async (program: Program<Coordinator>) => {
  const [configAccount] = PublicKey.findProgramAddressSync(
    [Buffer.from(CONFIG_SEED)],
    coordinatorAddress
  );
  return await program.account.coordinatorConfig.fetch(configAccount);
};

const getActiveCoordinator = async (program: Program<Coordinator>) => {
  return await program.account.coordinator.all([
    {
      memcmp: {
        offset: 8, // Offset for the `status` field in the coordinator data
        bytes: bs58.encode([1]), // Active status as a single byte
      },
    },
  ]);
};

describe("coordinator", () => {
  let coordinatorProgram;
  let wallet;

  beforeAll(async () => {
    coordinatorProgram = await setupProgram(AUTHORITY_KEYPAIR);
    wallet = (coordinatorProgram.provider as anchor.AnchorProvider).wallet;
    await requestAirdrop(
      coordinatorProgram.provider.connection,
      COORDINATOR_KEYPAIR.publicKey,
      1
    );
  });

  it("Setup Config", async () => {
    const config = await getConfig(coordinatorProgram);
    expect(config.coordinatorAdminAuthority).toEqual(wallet.publicKey);
    expect(config.usdcMint.toBase58()).toEqual(USDC_TOKEN.toBase58());
    //////////////////////////
    // Change Admin Authority
    //////////////////////////

    const coordinatorProgramWithCoordinatorWallet =
      await setupProgram(COORDINATOR_KEYPAIR);

    await expect(
      async () =>
        await coordinatorProgramWithCoordinatorWallet.methods
          .updateCoordinatorAuthority(AUTHORITY_KEYPAIR.publicKey)
          .rpc()
    ).rejects.toThrow("OnlyAdminCanUpdateAuthority");

    log.info("calling updateCoordinatorAuthority", wallet.publicKey.toBase58());
    await coordinatorProgram.methods
      .updateCoordinatorAuthority(AUTHORITY_KEYPAIR.publicKey)
      .rpc();

    const configChanged = await getConfig(coordinatorProgram);

    expect(configChanged.coordinatorAdminAuthority).toEqual(
      AUTHORITY_KEYPAIR.publicKey
    );

    //////////////////////////
    // Change Admin Authority with wrong authority
    //////////////////////////
    try {
      await coordinatorProgram.methods
        .updateCoordinatorAuthority(AUTHORITY_KEYPAIR.publicKey)
        .rpc();
      expect("This call should have failed").toBeNull();
    } catch (e) {
      //console.error("Other error caught:", e);
    }

    //////////////////////////
    // Change Admin Authority with right authority
    //////////////////////////
    log.info(
      "calling updateCoordinatorAuthority with right authority",
      AUTHORITY_KEYPAIR.publicKey.toBase58()
    );
    await coordinatorProgram.methods
      .updateCoordinatorAuthority(wallet.publicKey)
      .accounts({
        signer: AUTHORITY_KEYPAIR.publicKey,
      })
      .rpc();

    const configChangedBack = await getConfig(coordinatorProgram);

    expect(configChangedBack.coordinatorAdminAuthority).toEqual(
      wallet.publicKey
    );
  });

  it("Create Coordinator", async () => {
    const currentCoordinators = (await getActiveCoordinator(coordinatorProgram))
      .length;

    log.info("calling registerCoordinator", wallet.publicKey.toBase58());

    const tx = await registerCoordinator(coordinatorProgram, "test");

    log.info("registered coordinator tx", tx);

    const testCoordinator = await getCoordinator(
      coordinatorProgram,
      wallet.publicKey
    );

    expect(testCoordinator.state).toEqual({ pending: {} });
    expect(testCoordinator.name).toEqual("test");
    expect(testCoordinator.description).toEqual("Default description");
    expect(testCoordinator.authority).toEqual(AUTHORITY_KEYPAIR.publicKey);
    expect(testCoordinator.bump).not.toBeNull();

    /////////////////////////
    // Test approveCoordinator
    //////////////////////////
    log.info("approving coordinator tx", tx);

    const coordinatorAddress = getCoordinatorAddress(
      coordinatorProgram,
      wallet.publicKey
    );

    log.info("approving coordinatorAddress", coordinatorAddress.toBase58());
    const approveTx = await approveCoordinator(
      coordinatorProgram,
      wallet.publicKey
    );
    log.info("approved coordinator tx", approveTx);

    const approvedCoordinator = await getCoordinator(
      coordinatorProgram,
      wallet.publicKey
    );

    expect(approvedCoordinator.state).toEqual({ approved: {} });
    const activeCoordinators = await getActiveCoordinator(coordinatorProgram);
    expect(activeCoordinators).toHaveLength(currentCoordinators + 1);
  });
});
