import { PublicKey } from "@solana/web3.js";
import { IDLUpgradeBase } from "../shared/idl-upgrade-base";

/**
 * Command to upgrade the IDL (Interface Definition Language) for the Coordinator Pool program
 * This can be used independently of program upgrades, allowing IDL updates without
 * changing the program binary.
 *
 * Workflow:
 * 1. Create IDL buffer from IDL file (--idl-file)
 * 2. Transfer buffer authority to multisig (--transfer-authority)
 * 3. Execute upgrade via multisig
 *
 * Note: Build programs first using: yarn build:anchor
 *
 * Usage:
 *   # Full workflow: Create buffer, transfer to multisig, and upgrade
 *   coordinator-pool upgrade-idl --idl-file target/idl/coordinator_pool.json \
 *     --url mainnet \
 *     --wallet ~/.config/solana/deploy.json \
 *     --multisig GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
 *
 *   # Just upgrade with existing buffer
 *   coordinator-pool upgrade-idl <buffer-address> --url devnet
 *
 * Options:
 *   --idl-file      Path to IDL JSON file (creates buffer automatically)
 *   --buffer-wallet Wallet to use for creating buffer (defaults to --wallet)
 *   --url           RPC endpoint URL or network moniker
 *   --wallet        Path to wallet keypair
 *   --multisig      Squads multisig address (for mainnet operations)
 */
export class CoordinatorPoolUpgradeIdlCommand extends IDLUpgradeBase {
  protected getProgramId(): PublicKey {
    return this.coordinatorPoolProgram.programId;
  }

  protected getProgramDisplayName(): string {
    return "Coordinator Pool";
  }
}
