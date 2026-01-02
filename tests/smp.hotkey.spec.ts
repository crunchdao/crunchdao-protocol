import * as anchor from "@coral-xyz/anchor";
import { AnchorProvider, Wallet } from "@coral-xyz/anchor";
import { requestAirdrop, SmpHotkeyClient } from "@crunchdao/sdk";
import { signRemotePayer } from "./spec.utils";

import { USER_KEYPAIR, AUTHORITY_KEYPAIR } from "./spec.accounts.initialize";

import { setLevel } from "loglevel";
setLevel("warn");

describe("SMP Hotkey", () => {
  let smpHotkeyClient: SmpHotkeyClient;
  let provider: AnchorProvider;

  beforeAll(async () => {
    provider = anchor.AnchorProvider.env();
    console.log(USER_KEYPAIR.publicKey.toBase58());
    const wallet = new Wallet(USER_KEYPAIR);
    provider = new AnchorProvider(provider.connection, wallet, provider.opts);

    smpHotkeyClient = new SmpHotkeyClient(
      {
        connection: provider.connection,
        wallet,
      },
      {
        CRUNCH_FEE_RELAYER_WALLET: AUTHORITY_KEYPAIR.publicKey,
        remoteSigner: signRemotePayer,
      }
    );

    await requestAirdrop(provider.connection, AUTHORITY_KEYPAIR.publicKey, 100);
  });

  it("It should start without a hotkey", async () => {
    const hotkey = await smpHotkeyClient.getHotkey();
    expect(hotkey).toBeNull();
  });

  it("It should generate a hotkey", async () => {
    await smpHotkeyClient.resetHotkey();
    const hotkey = await smpHotkeyClient.getHotkey();
    expect(hotkey).not.toBeNull();

    // rotate a new key
    await smpHotkeyClient.resetHotkey();
    const hotkey2 = await smpHotkeyClient.getHotkey();
    expect(hotkey2).not.toBeNull();
    expect(hotkey.hotkey.toBase58()).not.toEqual(hotkey2.hotkey.toBase58());
    expect(hotkey.owner.toBase58()).toEqual(hotkey2.owner.toBase58());
  });
});
