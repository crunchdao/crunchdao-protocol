import * as anchor from "@coral-xyz/anchor";
import { Program, IdlAccounts } from "@coral-xyz/anchor";
import { PublicKey } from "@solana/web3.js";
import { bs58 } from "@coral-xyz/anchor/dist/cjs/utils/bytes";

import { COORDINATOR_KEYPAIR, USDC_TOKEN } from "../app/constants_localnet";
import { loadKeypair } from "../app/utils/keys";
import { requestAirdrop } from "../app/utils/utils";
import log from "../app/utils/logging";

import { Coordinator } from "../target/types/coordinator";
import {
  approveCoordinator,
  registerCoordinator,
  getCoordinator,
} from "../app/services/coordinator.service";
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
  let provider: anchor.AnchorProvider;
  anchor.setProvider(anchor.AnchorProvider.env());
  let coordinatorProgram = anchor.workspace.Coordinator as Program<Coordinator>;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    anchor.setProvider(provider);
    coordinatorProgram = new Program<Coordinator>(IDL, provider);

    /*try {
      const config: CoordinatorConfig = {
        bump: 255,
        owner: provider.wallet.publicKey,
        rewardProgramAuthority: provider.wallet.publicKey,
        usdcMint: USDC_TOKEN,
        slashCustody: provider.wallet.publicKey,
      };
      const tx = await coordinatorProgram.methods.initConfig(config).rpc();
      log.info("created coordinator config", tx);
    } catch (e) {
      console.error("Other error caught:", e);
    }*/

    await requestAirdrop(provider.connection, COORDINATOR_KEYPAIR.publicKey, 1);
  });

  it("Setup Config", async () => {
    const config = await getConfig(coordinatorProgram);
    log.info("config", config);
    expect(config.coordinatorAdminAuthority).toEqual(provider.wallet.publicKey);
    expect(config.usdcMint.toBase58()).toEqual(USDC_TOKEN.toBase58());
    //////////////////////////
    // Change Admin Authority
    //////////////////////////

    log.info(
      "calling updateCoordinatorAuthority",
      provider.wallet.publicKey.toBase58()
    );
    await coordinatorProgram.methods
      .updateCoordinatorAuthority(AUTHORITY_KEYPAIR.publicKey)
      .accounts({
        signer: provider.wallet.publicKey,
      })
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
      .updateCoordinatorAuthority(provider.wallet.publicKey)
      .accounts({
        signer: AUTHORITY_KEYPAIR.publicKey,
      })
      .rpc();

    const configChangedBack = await getConfig(coordinatorProgram);

    expect(configChangedBack.coordinatorAdminAuthority).toEqual(
      provider.wallet.publicKey
    );
  });

  it("Create Coordinator", async () => {
    const currentCoordinators = (await getActiveCoordinator(coordinatorProgram))
      .length;

    log.info(
      "calling registerCoordinator",
      provider.wallet.publicKey.toBase58()
    );

    const tx = await registerCoordinator(
      coordinatorProgram,
      COORDINATOR_KEYPAIR,
      "test"
    );

    log.info("registered coordinator tx", tx);
    const testCoordinator = await getCoordinator(
      coordinatorProgram,
      COORDINATOR_KEYPAIR.publicKey
    );

    expect(testCoordinator.state).toEqual({ pending: {} });
    expect(testCoordinator.name).toEqual("test");
    expect(testCoordinator.description).toEqual("Default description");
    expect(testCoordinator.authority).toEqual(COORDINATOR_KEYPAIR.publicKey);
    expect(testCoordinator.bump).not.toBeNull();

    /////////////////////////
    // Test approveCoordinator
    //////////////////////////
    log.info("approving coordinator tx", tx);

    await approveCoordinator(
      coordinatorProgram,
      provider.wallet.publicKey,
      COORDINATOR_KEYPAIR.publicKey
    );
    log.info("registered coordinator tx", tx);

    const approvedCoordinator = await getCoordinator(
      coordinatorProgram,
      COORDINATOR_KEYPAIR.publicKey
    );

    expect(approvedCoordinator.state).toEqual({ approved: {} });
    const activeCoordinators = await getActiveCoordinator(coordinatorProgram);
    expect(activeCoordinators).toHaveLength(currentCoordinators + 1);
  });
});
