import {
  AccountMeta,
  PublicKey,
  PublicKeyInitData,
  SYSVAR_CLOCK_PUBKEY,
  SYSVAR_RENT_PUBKEY,
  TransactionInstruction,
} from "@solana/web3.js";
import { getIDLPDA, IDL_DISCRIMINATOR } from "@crunchdao/shared-cli";
import { BaseCommand } from "@crunchdao/shared-cli";
import { BN } from "@coral-xyz/anchor";

export class CoordinatorUpgradeCommand extends BaseCommand {
  async execute(upgradeOptions: { buffer: string; idlBuffer?: string }): Promise<void> {
    try {
      this.displayAction(
        "Upgrading coordinator program",
        this.coordinatorProgram.programId.toBase58()
      );

      console.log(`Network URL: ${this.network}`);
      console.log(`Multisig PDA: ${this.networkConstants?.MULTISIG_ADDRESS?.toBase58()}`);
      console.log(`Multisig Vault Index: 0`);
      console.log(`Program ID: ${this.coordinatorProgram.programId.toBase58()}`);
      console.log(`Buffer: ${upgradeOptions.buffer}`);
      console.log(`Spill Address: ${this.provider.wallet.publicKey.toBase58()}`);
      console.log(`IDL Buffer: ${upgradeOptions.idlBuffer ? upgradeOptions.idlBuffer : "None"}`);
      console.log("Initializing...");

      await this.executeOrProposeInstructions(async () => {
        const ugradeInstruction = await this.getUpgradeInstructions(
          this.coordinatorProgram.programId,
          upgradeOptions
        );
        const idlInstruction = await this.getIdlInstructions(
          this.coordinatorProgram.programId,
          upgradeOptions
        );
        return [ugradeInstruction, idlInstruction].filter(
          (ix): ix is TransactionInstruction => ix !== undefined
        );
      }, "Upgrade coordinator program");
      this.displayActionComplete("Upgrade has been prepared", this.isMultisigMode());
    } catch (error) {
      console.error("❌ Error upgrading coordinator program:", error);
      throw error;
    }
  }

  async getIdlInstructions(
    programId: PublicKey,
    upgradeOptions: {
      buffer: string;
      idlBuffer?: string;
    }
  ): Promise<TransactionInstruction | undefined> {
    let idlKeys: AccountMeta[];
    if (upgradeOptions.idlBuffer) {
      idlKeys = [
        {
          pubkey: new PublicKey(upgradeOptions.idlBuffer),
          isSigner: false,
          isWritable: true,
        },
        {
          pubkey: await getIDLPDA(new PublicKey(programId)),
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
        programId: new PublicKey(programId),
        data: IDL_DISCRIMINATOR,
        keys: idlKeys,
      });
    }
    return undefined;
  }

  async getUpgradeInstructions(
    programId: PublicKey,
    upgradeOptions: {
      buffer: string;
      idlBuffer?: string;
    }
  ) {
    const upgradeData = new BN(3, 10);
    const keys: AccountMeta[] = [
      {
        pubkey: new PublicKey(programId), // program id
        isWritable: true,
        isSigner: false,
      },
      {
        pubkey: new PublicKey(upgradeOptions.buffer), // buffer address
        isWritable: true,
        isSigner: false,
      },
      {
        pubkey: new PublicKey(this.provider.wallet.publicKey.toBase58()), // address that claims rent (mostly old program authority)
        isWritable: true,
        isSigner: false,
      },
      {
        pubkey: SYSVAR_RENT_PUBKEY,
        isWritable: false,
        isSigner: false,
      },
      {
        pubkey: SYSVAR_CLOCK_PUBKEY,
        isWritable: false,
        isSigner: false,
      },
      {
        pubkey: new PublicKey(this.networkConstants?.MULTISIG_VAULT as PublicKeyInitData), // squad vault
        isWritable: false,
        isSigner: true,
      },
    ];
    return new TransactionInstruction({
      programId: new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111"),
      data: upgradeData.toArrayLike(Buffer, "le", 4),
      keys,
    });
  }
}
