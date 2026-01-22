import chalk from "chalk";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
  formatTransactionWithLink,
} from "@crunchdao/shared-cli";

// Hotkey seed constant (matches the program)
const SMP_HOTKEY_SEED = "smp_hotkey";

export class ResetHotkeyCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const signer = this.getSigner();

      // Generate a new random hotkey
      const newHotkey = Keypair.generate().publicKey;

      // Derive the hotkey PDA
      const [hotkeyPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(SMP_HOTKEY_SEED), signer.toBuffer()],
        this.coordinatorProgram.programId
      );

      this.displayAction("Resetting hotkey");

      const tx = await this.coordinatorProgram.methods
        .resetHotkey(newHotkey)
        .accounts({
          payer: signer,
        })
        .rpc();

      console.log(chalk.green.bold("\n✅ Hotkey Reset Successfully\n"));

      const table = createTableWithoutBorders();
      table.push(
        [chalk.yellow("New Hotkey:"), formatAddressWithLink(newHotkey.toBase58(), this.network)],
        [chalk.yellow("Account:"), formatAddressWithLink(hotkeyPDA.toBase58(), this.network)],
        [chalk.yellow("Owner:"), formatAddressWithLink(signer.toBase58(), this.network)],
        [chalk.yellow("Transaction:"), formatTransactionWithLink(tx, this.network)]
      );
      console.log(table.toString());

      console.log(
        chalk.gray("\nYour hotkey has been updated. Use this new hotkey for SMP operations.")
      );
    } catch (error) {
      console.error(chalk.red.bold("\n❌ Error resetting hotkey:"), error);
      throw error;
    }
  }
}
