import {
  PROGRAM_VERSION,
  withSetRealmAuthority,
  SetRealmAuthorityAction,
} from "@solana/spl-governance";
import { Transaction, Connection } from "@solana/web3.js";

import {
  AUTHORITY_KEYPAIR,
  RPC_NODE,
  MULTISIG_AUTHORITY,
} from "../constants_devnet";

import { GOVERNANCE_ADDRESS, REALM_ID, STAKING_ADDRESS } from "../constants";
import { AnchorProvider, Idl, Program, Wallet } from "@coral-xyz/anchor";
import IDL from "../../target/idl/staking.json";

/////////////////////////////////////
// This hands over the authority of the realms and all programs to the multisig
/////////////////////////////////////

async function main() {
  const client = new Connection(RPC_NODE);
  const provider = new AnchorProvider(
    client,
    new Wallet(AUTHORITY_KEYPAIR),
    {}
  );

  const program = new Program(IDL as Idl, provider);

  const tx = new Transaction();
  withSetRealmAuthority(
    tx.instructions,
    GOVERNANCE_ADDRESS(),
    PROGRAM_VERSION,
    REALM_ID,
    AUTHORITY_KEYPAIR.publicKey,
    MULTISIG_AUTHORITY,
    SetRealmAuthorityAction.SetUnchecked
  );
  tx.instructions.push(
    await program.methods
      .updateGovernanceAuthority(MULTISIG_AUTHORITY)
      .instruction()
  );

  await provider.sendAndConfirm(tx, [AUTHORITY_KEYPAIR]);
}

main();
