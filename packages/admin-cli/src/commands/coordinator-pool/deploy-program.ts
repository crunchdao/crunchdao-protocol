import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "@crunchdao/shared-cli";
import { execSync } from "child_process";
import * as fs from "fs";
import chalk from "chalk";

/**
 * Command to deploy the Coordinator Pool program
 *
 * Workflow for Devnet/Direct deployment:
 * 1. Run: anchor deploy --provider.cluster devnet --program-name coordinator_pool
 *
 * Workflow for Mainnet/Multisig deployment:
 * 1. Write program to buffer: solana program write-buffer target/deploy/coordinator_pool.so
 * 2. Transfer buffer authority to multisig vault
 * 3. Manual upgrade through multisig UI using the buffer
 *
 * Note: Build programs first using: yarn build:anchor
 *
 * Usage:
 *   # Deploy to devnet (direct)
 *   coordinator-pool deploy-program --url devnet
 *
 *   # Prepare for mainnet deployment via multisig
 *   coordinator-pool deploy-program \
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
export class CoordinatorPoolDeployProgramCommand extends BaseCommand {
  async execute(options?: { bufferWallet?: string }): Promise<void> {
    try {
      const programPath = "target/deploy/coordinator_pool.so";
      const programName = "coordinator_pool";

      // Verify program file exists
      if (!fs.existsSync(programPath)) {
        throw new Error(
          `Program file not found: ${programPath}\nRun 'yarn build:anchor' first`
        );
      }

      if (this.isMultisigMode()) {
        // Multisig workflow: create buffer and transfer authority
        console.log("\n═══════════════════════════════════════════════════════════");
        console.log("Program Deployment via Multisig");
        console.log("═══════════════════════════════════════════════════════════\n");

        console.log("📝 Step 1: Creating program buffer...");
        const bufferAddress = await this.writeProgramBuffer(programPath, options?.bufferWallet);
        console.log(chalk.green(`\n✅ Buffer created: ${bufferAddress}\n`));

        console.log("🔐 Step 2: Transferring buffer authority to multisig...");
        await this.transferBufferAuthority(bufferAddress, options?.bufferWallet);
        console.log(chalk.green(`✅ Buffer authority transferred to multisig\n`));

        console.log(chalk.cyan("═══════════════════════════════════════════════════════════"));
        console.log(chalk.cyan.bold("\n✅ Program buffer ready for deployment!"));
        console.log(chalk.cyan("═══════════════════════════════════════════════════════════\n"));

        console.log(chalk.yellow("Next steps:"));
        console.log(`  1. Go to Squads multisig UI`);
        console.log(`  2. Create a program upgrade transaction`);
        console.log(`  3. Program ID: ${chalk.white(this.program.programId.toBase58())}`);
        console.log(`  4. Buffer Address: ${chalk.white(bufferAddress)}`);
        console.log(`  5. Have multisig members approve and execute\n`);
      } else {
        // Direct deployment (devnet/localhost)
        console.log("\n═══════════════════════════════════════════════════════════");
        console.log("Direct Program Deployment");
        console.log("═══════════════════════════════════════════════════════════\n");

        console.log(` Deploying ${programName} to ${this.network}...\n`);
        await this.deployProgram(programName);
        console.log(chalk.green(`\n✅ Program deployed successfully!\n`));
      }
    } catch (error) {
      console.error(chalk.red("❌ Error deploying Coordinator Pool program:"), error);
      throw error;
    }
  }

  /**
   * Deploys program directly using anchor deploy
   */
  private async deployProgram(programName: string): Promise<void> {
    const walletPath = this.resolvedOptions.wallet;

    const cmd = [
      "anchor",
      "deploy",
      "--provider.cluster",
      this.network,
      "--provider.wallet",
      walletPath,
      "--program-name",
      programName,
    ].join(" ");

    console.log(`  Command: ${cmd}\n`);

    try {
      execSync(cmd, { encoding: "utf-8", stdio: "inherit" });
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to deploy program: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Writes program to a buffer
   */
  private async writeProgramBuffer(
    programPath: string,
    bufferWallet?: string
  ): Promise<string> {
    const walletPath = bufferWallet || this.resolvedOptions.wallet;

    console.log(`  Program: ${programPath}`);
    console.log(`  Buffer Wallet: ${walletPath}`);
    console.log(`  Network: ${this.network}`);

    const cmd = [
      "solana",
      "program",
      "write-buffer",
      programPath,
      "--url",
      this.network,
      "--keypair",
      walletPath,
    ].join(" ");

    console.log(`  Command: ${cmd}\n`);

    try {
      const output = execSync(cmd, { encoding: "utf-8" });
      console.log(output);

      // Extract buffer address from output
      const match = output.match(/Buffer: ([A-Za-z0-9]+)/);
      if (!match) {
        throw new Error("Could not extract buffer address from output");
      }

      return match[1];
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to write program buffer: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Transfers program buffer authority to the multisig
   */
  private async transferBufferAuthority(
    bufferAddress: string,
    bufferWallet?: string
  ): Promise<void> {
    if (!this.networkConstants?.MULTISIG_VAULT) {
      throw new Error("Multisig vault address not configured for this network");
    }

    const walletPath = bufferWallet || this.resolvedOptions.wallet;
    const newAuthority = this.networkConstants.MULTISIG_VAULT.toBase58();

    console.log(`  Buffer: ${bufferAddress}`);
    console.log(`  Current Authority Wallet: ${walletPath}`);
    console.log(`  New Authority (Multisig Vault): ${newAuthority}`);

    const cmd = [
      "solana",
      "program",
      "set-buffer-authority",
      bufferAddress,
      "--new-buffer-authority",
      newAuthority,
      "--url",
      this.network,
      "--keypair",
      walletPath,
    ].join(" ");

    console.log(`  Command: ${cmd}\n`);

    try {
      const output = execSync(cmd, { encoding: "utf-8" });
      console.log(output);
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to transfer buffer authority: ${error.message}`);
      }
      throw error;
    }
  }
}
