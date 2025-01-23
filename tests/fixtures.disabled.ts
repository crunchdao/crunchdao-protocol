import { skip } from "node:test";
import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { getOrCreateAssociatedTokenAccount, mintTo } from "@solana/spl-token";
import log from "../app/utils/logging";

import { Coordinator } from "../target/types/coordinator";
import { registerCoordinator } from "../app/services/coordinator.service";
import {
  COORDINATOR_KEYPAIR_FOR_STAKING,
  AUTHORITY_KEYPAIR,
  CRNCH_TOKEN,
  USDC_TOKEN,
} from "../app/constants_localnet";
import { requestAirdrop } from "../app/utils/utils";

describe("data fixture", () => {
  anchor.setProvider(anchor.AnchorProvider.env());

  const coordinatorProgram = anchor.workspace
    .Coordinator as Program<Coordinator>;

  beforeAll(async () => {
    await requestAirdrop(
      coordinatorProgram.provider.connection,
      COORDINATOR_KEYPAIR_FOR_STAKING.publicKey,
      5
    );
  });

  it("creates a registered coordinator from keypair coordinator_for_staking with some tokens", async () => {
    const registeredCoordinatorTokenAccountCrunch =
      await getOrCreateAssociatedTokenAccount(
        coordinatorProgram.provider.connection,
        AUTHORITY_KEYPAIR,
        CRNCH_TOKEN,
        COORDINATOR_KEYPAIR_FOR_STAKING.publicKey
      );

    const mintTxCrunch = await mintTo(
      coordinatorProgram.provider.connection,
      AUTHORITY_KEYPAIR,
      CRNCH_TOKEN,
      registeredCoordinatorTokenAccountCrunch.address,
      AUTHORITY_KEYPAIR,
      1_000_000 * 10 ** 6
    );

    const registeredCoordinatorTokenAccountUsdc =
      await getOrCreateAssociatedTokenAccount(
        coordinatorProgram.provider.connection,
        AUTHORITY_KEYPAIR,
        USDC_TOKEN,
        COORDINATOR_KEYPAIR_FOR_STAKING.publicKey
      );

    const mintTxUsdc = await mintTo(
      coordinatorProgram.provider.connection,
      AUTHORITY_KEYPAIR,
      USDC_TOKEN,
      registeredCoordinatorTokenAccountUsdc.address,
      AUTHORITY_KEYPAIR,
      1_000_000 * 10 ** 6
    );

    log.info(
      "mintTo tx",
      mintTxCrunch,
      mintTxUsdc,
      registeredCoordinatorTokenAccountCrunch.address,
      registeredCoordinatorTokenAccountUsdc.address
    );

    log.info(
      "calling registerCoordinator",
      (
        coordinatorProgram.provider as anchor.AnchorProvider
      ).wallet.publicKey.toBase58(),
      COORDINATOR_KEYPAIR_FOR_STAKING.publicKey.toBase58()
    );

    const tx = await registerCoordinator(
      coordinatorProgram,
      COORDINATOR_KEYPAIR_FOR_STAKING,
      "registered coordinator with crunch tokens for staking"
    );

    log.info("registered coordinator tx", tx);
  });
});
