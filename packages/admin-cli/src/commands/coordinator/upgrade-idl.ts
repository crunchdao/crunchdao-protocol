import { PublicKey, TransactionInstruction, AccountMeta } from "@solana/web3.js";
import { getIDLPDA, IDL_DISCRIMINATOR } from "@crunchdao/shared-cli";
import { BaseCommand } from "@crunchdao/shared-cli";

/**
 * Command to upgrade the IDL (Interface Definition Language) for the Coordinator program
 * This can be used independently of program upgrades, allowing IDL updates without
 * changing the program binary.
 *
 * Usage:
 *   coordinator upgrade-idl <idl-buffer-address>
 *
 * Options:
 *   --url          RPC endpoint URL or network moniker (mainnet, devnet, localhost)
 *   --wallet       Path to wallet keypair
 *   --multisig     Squads multisig address (for mainnet operations)
 *
 * Examples:
 *   # Upgrade IDL on devnet (direct execution)
 *   crunch-admin coordinator upgrade-idl 5Kf8... --url devnet
 *
 *   # Propose IDL upgrade to multisig on mainnet
 *   crunch-admin coordinator upgrade-idl 5Kf8... \
 *     --url mainnet \
 *     --multisig GyNbz9cfYaSPJTVnWyUVwb3SJonFDhEZAqh2qPATwQPg
 *
 * The IDL buffer must be created first using:
 *   anchor idl write-buffer <program-id> --filepath target/idl/coordinator.json
 */
export class CoordinatorUpgradeIdlCommand extends BaseCommand {
  async execute(idlBufferAddress: string): Promise<void> {
    try {
      if (!idlBufferAddress) {
        throw new Error("IDL buffer address is required");
      }

      // Validate the buffer address
      let idlBuffer: PublicKey;
      try {
        idlBuffer = new PublicKey(idlBufferAddress);
      } catch {
        throw new Error(`Invalid IDL buffer address: ${idlBufferAddress}`);
      }

      this.displayAction("Upgrading Coordinator IDL", this.program.programId.toBase58());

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
      }, "Upgrade Coordinator IDL");

      this.displayActionComplete("IDL upgrade has been prepared", this.isMultisigMode());

      if (this.isMultisigMode()) {
        console.log("\nℹ️  The IDL upgrade proposal has been created in the multisig.");
        console.log("   Other signers must approve it before it can be executed.");
      }
    } catch (error) {
      console.error("❌ Error upgrading Coordinator IDL:", error);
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
