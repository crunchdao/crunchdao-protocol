import { PublicKey, TransactionInstruction, AccountMeta } from "@solana/web3.js";
import { getIDLPDA, IDL_DISCRIMINATOR } from "@crunchdao/shared-cli";
import { BaseCommand } from "@crunchdao/shared-cli";
import { execSync } from "child_process";
import * as fs from "fs";

/**
 * Command to upgrade the IDL (Interface Definition Language) for the Coordinator Pool program
 * This can be used independently of program upgrades, allowing IDL updates without
 * changing the program binary.
 *
 * Workflow:
 * 1. Build programs (optional, --build flag)
 * 2. Create IDL buffer from IDL file (--idl-file)
 * 3. Transfer buffer authority to multisig (--transfer-authority)
 * 4. Execute upgrade via multisig
 *
 * Usage:
 *   # Full workflow: Build, create buffer, transfer to multisig, and upgrade
 *   coordinator-pool upgrade-idl --idl-file target/idl/coordinator_pool.json \
 *     --build \
 *     --url mainnet \
 *     --wallet ~/.config/solana/deploy.json \
 *     --multisig GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
 *
 *   # Just upgrade with existing buffer
 *   coordinator-pool upgrade-idl <buffer-address> --url devnet
 *
 * Options:
 *   --idl-file      Path to IDL JSON file (creates buffer automatically)
 *   --build         Build programs before creating buffer (runs anchor build)
 *   --buffer-wallet Wallet to use for creating buffer (defaults to --wallet)
 *   --url           RPC endpoint URL or network moniker
 *   --wallet        Path to wallet keypair
 *   --multisig      Squads multisig address (for mainnet operations)
 */
export class CoordinatorPoolUpgradeIdlCommand extends BaseCommand {
  async execute(
    idlBufferAddress?: string,
    options?: { idlFile?: string; bufferWallet?: string; build?: boolean }
  ): Promise<void> {
    try {
      let idlBuffer: PublicKey;

      // If --idl-file is provided, create buffer and transfer authority
      if (options?.idlFile) {
        console.log("\n═══════════════════════════════════════════════════════════");
        console.log("Full IDL Upgrade Workflow");
        console.log("═══════════════════════════════════════════════════════════\n");

        // Step 0: Build programs (optional)
        if (options.build) {
          console.log("🔨 Step 0: Building programs...");
          await this.buildPrograms();
          console.log(`✅ Programs built successfully\n`);
        }

        // Step 1: Create IDL buffer
        console.log("📝 Step 1: Creating IDL buffer...");
        const bufferAddress = await this.createIdlBuffer(options.idlFile, options.bufferWallet);
        idlBuffer = new PublicKey(bufferAddress);
        console.log(`✅ Buffer created: ${bufferAddress}\n`);

        // Step 2: Transfer buffer authority to multisig (if in multisig mode)
        if (this.isMultisigMode()) {
          console.log("🔐 Step 2: Transferring buffer authority to multisig...");
          await this.transferBufferAuthority(bufferAddress, options.bufferWallet);
          console.log(`✅ Buffer authority transferred to multisig\n`);
        } else {
          console.log("ℹ️  Step 2: Skipping authority transfer (not in multisig mode)\n");
        }

        // Step 3: Upgrade IDL
        console.log("🚀 Step 3: Upgrading IDL...");
      } else {
        // Old workflow: just upgrade with provided buffer address
        if (!idlBufferAddress) {
          throw new Error(
            "Either provide an IDL buffer address or use --idl-file to create one automatically"
          );
        }

        try {
          idlBuffer = new PublicKey(idlBufferAddress);
        } catch {
          throw new Error(`Invalid IDL buffer address: ${idlBufferAddress}`);
        }
      }

      this.displayAction("Upgrading Coordinator Pool IDL", this.program.programId.toBase58());

      console.log(`Network URL: ${this.network}`);
      console.log(`Program ID: ${this.program.programId.toBase58()}`);
      console.log(`IDL Buffer: ${idlBuffer.toBase58()}`);
      console.log(`Authority: ${this.getSigner()}`);

      if (this.isMultisigMode()) {
        console.log(`Multisig Address: ${this.networkConstants?.MULTISIG_ADDRESS?.toBase58()}`);
        console.log(`Multisig Vault: ${this.networkConstants?.MULTISIG_VAULT?.toBase58()}`);
      }

      console.log("\nInitializing IDL upgrade...");

      await this.executeOrProposeInstructions(async () => {
        const idlInstruction = await this.createIdlUpgradeInstruction(
          this.program.programId,
          idlBuffer
        );
        return [idlInstruction];
      }, "Upgrade Coordinator Pool IDL");

      this.displayActionComplete("IDL upgrade has been prepared", this.isMultisigMode());

      if (this.isMultisigMode()) {
        console.log("\nℹ️  The IDL upgrade proposal has been created in the multisig.");
        console.log("   Other signers must approve it before it can be executed.");
      }
    } catch (error) {
      console.error("❌ Error upgrading Coordinator Pool IDL:", error);
      throw error;
    }
  }

  /**
   * Builds all programs using anchor build
   */
  private async buildPrograms(): Promise<void> {
    console.log(`  Running: anchor build\n`);

    try {
      execSync("anchor build", { encoding: "utf-8", stdio: "inherit" });
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to build programs: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Creates an IDL buffer from an IDL file using anchor CLI
   */
  private async createIdlBuffer(idlFilePath: string, bufferWallet?: string): Promise<string> {
    // Verify IDL file exists
    if (!fs.existsSync(idlFilePath)) {
      throw new Error(`IDL file not found: ${idlFilePath}`);
    }

    const walletPath = bufferWallet || this.resolvedOptions.wallet;
    const programId = this.program.programId.toBase58();

    console.log(`  IDL File: ${idlFilePath}`);
    console.log(`  Buffer Wallet: ${walletPath}`);
    console.log(`  Program ID: ${programId}`);

    // Build anchor command
    const cmd = [
      "anchor",
      "idl",
      "write-buffer",
      programId,
      "--filepath",
      idlFilePath,
      "--provider.cluster",
      this.network,
      "--provider.wallet",
      walletPath,
    ].join(" ");

    console.log(`  Command: ${cmd}\n`);

    try {
      const output = execSync(cmd, { encoding: "utf-8" });
      console.log(output);

      // Extract buffer address from output
      const match = output.match(/Idl buffer created: ([A-Za-z0-9]+)/);
      if (!match) {
        throw new Error("Could not extract buffer address from anchor output");
      }

      return match[1];
    } catch (error) {
      if (error instanceof Error) {
        throw new Error(`Failed to create IDL buffer: ${error.message}`);
      }
      throw error;
    }
  }

  /**
   * Transfers IDL buffer authority to the multisig
   */
  private async transferBufferAuthority(bufferAddress: string, bufferWallet?: string): Promise<void> {
    if (!this.networkConstants?.MULTISIG_VAULT) {
      throw new Error("Multisig vault address not configured for this network");
    }

    const walletPath = bufferWallet || this.resolvedOptions.wallet;
    const programId = this.program.programId.toBase58();
    const newAuthority = this.networkConstants.MULTISIG_VAULT.toBase58();

    console.log(`  Buffer: ${bufferAddress}`);
    console.log(`  Current Authority Wallet: ${walletPath}`);
    console.log(`  New Authority (Multisig Vault): ${newAuthority}`);
    console.log(`  Program ID: ${programId}`);

    // Build anchor command
    const cmd = [
      "anchor",
      "idl",
      "set-authority",
      "--program-id",
      programId,
      "--new-authority",
      newAuthority,
      bufferAddress,
      "--provider.cluster",
      this.network,
      "--provider.wallet",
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

  /**
   * Creates the IDL upgrade instruction
   * This instruction writes the new IDL from the buffer to the IDL account
   */
  private async createIdlUpgradeInstruction(
    programId: PublicKey,
    idlBuffer: PublicKey
  ): Promise<TransactionInstruction> {
    const idlPda = await getIDLPDA(programId);

    const keys: AccountMeta[] = [
      {
        pubkey: idlBuffer,
        isSigner: false,
        isWritable: true,
      },
      {
        pubkey: idlPda,
        isSigner: false,
        isWritable: true,
      },
      {
        pubkey: new PublicKey(this.getSigner()),
        isSigner: true,
        isWritable: true,
      },
    ];

    return new TransactionInstruction({
      programId: programId,
      data: IDL_DISCRIMINATOR,
      keys,
    });
  }
}
