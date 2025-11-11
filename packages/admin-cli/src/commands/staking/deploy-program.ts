import { PublicKey } from "@solana/web3.js";
import { ProgramDeploymentBase } from "../shared/program-deployment-base";

/**
 * Command to deploy the Staking program
 *
 * Workflow for Devnet/Direct deployment:
 * 1. Run: anchor deploy --provider.cluster devnet --program-name staking
 *
 * Workflow for Mainnet/Multisig deployment:
 * 1. Write program to buffer: solana program write-buffer target/deploy/staking.so
 * 2. Transfer buffer authority to multisig vault
 * 3. Manual upgrade through multisig UI using the buffer
 *
 * Note: Build programs first using: yarn build:anchor
 *
 * Usage:
 *   # Deploy to devnet (direct)
 *   staking deploy-program --url devnet
 *
 *   # Prepare for mainnet deployment via multisig
 *   staking deploy-program \
 *     --url mainnet \
 *     --wallet ~/.config/solana/deploy.json \
 *     --multisig GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
 *
 * Options:
 *   --buffer-wallet Wallet to use for creating buffer (defaults to --wallet)
 *   --url           RPC endpoint URL or network moniker
 *   --wallet        Path to wallet keypair
 *   --multisig      Squads multisig address (for mainnet operations)
 */
export class StakingDeployProgramCommand extends ProgramDeploymentBase {
  protected getProgramId(): PublicKey {
    return this.stakingProgram.programId;
  }

  protected getProgramName(): string {
    return "staking";
  }

  protected getProgramDisplayName(): string {
    return "Staking";
  }
}
