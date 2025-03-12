import * as anchor from "@coral-xyz/anchor";
import { Wallet, AnchorProvider, Program } from "@coral-xyz/anchor";
import { Connection, PublicKey } from "@solana/web3.js";

console.log("importing devnet constants");
import { AUTHORITY_KEYPAIR, CRNCH_TOKEN, RPC_NODE } from "../constants_devnet";

console.log("global imports done");

import { getStakingProgram, Staking, StakingIDL } from "../staking-exports";

async function main() {
  console.log("Creating new connection to client with RPC node", RPC_NODE);

  const client = new Connection(RPC_NODE);
  console.log(
    "Connecting to client with wallet",
    AUTHORITY_KEYPAIR.publicKey.toBase58()
  );
  const provider = new AnchorProvider(
    client,
    new Wallet(AUTHORITY_KEYPAIR),
    {}
  );

  console.log(
    "Fetching IDL for Staking program on address",
    StakingIDL.address
  );
  const program = getStakingProgram(provider);

  console.log("Staking program created with address", StakingIDL.address);
  type StakingConfig = anchor.IdlAccounts<Staking>["stakingConfig"];

  const [stakingConfig, configBump] = PublicKey.findProgramAddressSync(
    [Buffer.from("staking_config")],
    new PublicKey(StakingIDL.address)
  );

  const config: StakingConfig = {
    bump: configBump,
    crnchMint: CRNCH_TOKEN,
  };

  console.log("Initializing staking config", config);
  const tx = await program.methods
    .initConfig(config)
    .accounts({
      signer: AUTHORITY_KEYPAIR.publicKey,
    })
    .signers([AUTHORITY_KEYPAIR])
    .rpc();

  console.log("Staking config initialized", tx);
}

main();
