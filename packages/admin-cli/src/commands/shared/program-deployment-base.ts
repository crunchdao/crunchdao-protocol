import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "@crunchdao/shared-cli";
import { execSync } from "child_process";
import * as fs from "fs";
import chalk from "chalk";

/**
 * Base class for program deployment commands
 * Handles common deployment logic for both direct and multisig deployments
 */
export abstract class ProgramDeploymentBase extends BaseCommand {
  /**
   * Get the program ID for this specific program
   */
  protected abstract getProgramId(): PublicKey;

  /**
   * Get the program name (e.g., "coordinator", "staking", "coordinator_pool")
   */
  protected abstract getProgramName(): string;

  /**
   * Get the human-readable program display name (e.g., "Coordinator", "Staking")
   */
  protected abstract getProgramDisplayName(): string;

  /**
   * Execute the deployment workflow
   */
  async execute(options?: { bufferWallet?: string; build?: boolean }): Promise<void> {
    try {
      const programName = this.getProgramName();
      const programPath = `target/deploy/${programName}.so`;

      // Build program if --build flag is set
      if (options?.build) {
        await this.buildProgram(programPath);
      }

      // Verify program file exists
      if (!fs.existsSync(programPath)) {
        throw new Error(`Program file not found: ${programPath}\nRun 'yarn build:anchor' first`);
      }

      if (this.isMultisigMode()) {
        await this.executeMultisigDeployment(programPath, options?.bufferWallet);
      } else {
        await this.executeDirectDeployment(programName);
      }
    } catch (error) {
      const displayName = this.getProgramDisplayName();
      console.error(chalk.red(`❌ Error deploying ${displayName} program:`), error);
      throw error;
    }
  }

  /**
   * Build the program using yarn build:anchor
   */
  private async buildProgram(programPath: string): Promise<void> {
    console.log("\n🔨 Building program...");

    // Remove existing program binary if it exists
    if (fs.existsSync(programPath)) {
      console.log(`  Removing existing binary: ${programPath}`);
      fs.unlinkSync(programPath);
    }

    // Run yarn build:anchor
    const cmd = "yarn build:anchor";
    console.log(`  Command: ${cmd}\n`);

    try {
      execSync(cmd, { encoding: "utf-8", stdio: "inherit" });
      console.log(chalk.green("\n✅ Program built successfully!\n"));
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to build program: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Execute multisig deployment workflow
   */
  private async executeMultisigDeployment(
    programPath: string,
    bufferWallet?: string
  ): Promise<void> {
    console.log("\n═══════════════════════════════════════════════════════════");
    console.log("Program Deployment via Multisig");
    console.log("═══════════════════════════════════════════════════════════\n");

    console.log("📝 Step 1: Creating program buffer...");
    const bufferAddress = await this.writeProgramBuffer(programPath, bufferWallet);
    console.log(chalk.green(`\n✅ Buffer created: ${bufferAddress}\n`));

    console.log("🔐 Step 2: Transferring buffer authority to multisig...");
    await this.transferBufferAuthority(bufferAddress, bufferWallet);
    console.log(chalk.green(`✅ Buffer authority transferred to multisig\n`));

    console.log(chalk.cyan("═══════════════════════════════════════════════════════════"));
    console.log(chalk.cyan.bold("\n✅ Program buffer ready for deployment!"));
    console.log(chalk.cyan("═══════════════════════════════════════════════════════════\n"));

    console.log(chalk.yellow("Next steps:"));
    console.log(`  1. Go to Squads multisig UI`);
    console.log(`  2. Create a program upgrade transaction`);
    console.log(`  3. Program ID: ${chalk.white(this.getProgramId().toBase58())}`);
    console.log(`  4. Buffer Address: ${chalk.white(bufferAddress)}`);
    console.log(`  5. Have multisig members approve and execute\n`);
  }

  /**
   * Execute direct deployment workflow
   */
  private async executeDirectDeployment(programName: string): Promise<void> {
    console.log("\n═══════════════════════════════════════════════════════════");
    console.log("Direct Program Deployment");
    console.log("═══════════════════════════════════════════════════════════\n");

    console.log(` Deploying ${programName} to ${this.network}...\n`);
    await this.deployProgram(programName);
    console.log(chalk.green(`\n✅ Program deployed successfully!\n`));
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
  private async writeProgramBuffer(programPath: string, bufferWallet?: string): Promise<string> {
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
