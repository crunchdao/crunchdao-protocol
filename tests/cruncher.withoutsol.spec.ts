import {
  CruncherServiceWithContext,
  CruncherService,
} from "../lib/services/cruncher.service";
import { CrunchAccountService } from "../lib/services/crunch.account.service";

import { setupProgram } from "./spec.utils";
import {
  USER_WITHOUTSOL_KEYPAIR,
  AUTHORITY_KEYPAIR,
} from "../app/constants_localnet";
import { AnchorProvider } from "@coral-xyz/anchor";

import { setLevel } from "../lib/utils/logging";
import { signRemotePayer } from "./spec.utils";
setLevel("debug");

describe("Cruncher actions lifecycle without solana in the wallet", () => {
  let cruncherService: CruncherService;
  beforeAll(async () => {
    const coordinatorProgram = await setupProgram(USER_WITHOUTSOL_KEYPAIR);

    cruncherService = CruncherServiceWithContext({
      program: coordinatorProgram,
      remoteSigner: signRemotePayer,
      CRUNCH_DAO_WALLET: AUTHORITY_KEYPAIR.publicKey,
    });
  });

  it("should create a cruncher", async () => {
    const provider = cruncherService.getProgram().provider as AnchorProvider;

    const balance = await provider.connection.getBalance(
      USER_WITHOUTSOL_KEYPAIR.publicKey,
    );
    expect(balance).toBe(0);

    const CRUNCHER_NAME = "test";
    const tx = await cruncherService.createCruncher(CRUNCHER_NAME);
    console.log("transaction", tx);
    expect(tx).toBeDefined();

    const crunchAccountService = cruncherService.getAccountService();
    const cruncher = await crunchAccountService.getCruncher(
      provider.wallet.publicKey,
    );
    expect(cruncher.account.name).toBe(CRUNCHER_NAME);
  });
});
