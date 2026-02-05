import chalk from "chalk";
import { createHash } from "crypto";
import {
  setCoordinatorCertificateInstruction,
  getCoordinatorCertificateAddress,
} from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class SetCertificateCommand extends EnhancedBaseCommand {
  async execute(certPubkeyDer: string, slotStr?: string): Promise<void> {
    try {
      const slot = slotStr ? parseInt(slotStr) : 0;
      if (slot !== 0 && slot !== 1) {
        console.error(chalk.red("❌ Slot must be 0 (primary) or 1 (secondary)"));
        process.exit(1);
      }

      // Parse the DER-encoded public key from base64
      let certBuffer: Buffer;
      try {
        certBuffer = Buffer.from(certPubkeyDer, "base64");
      } catch {
        console.error(
          chalk.red(
            "❌ Invalid base64 input. Provide the certificate public key in base64 DER format."
          )
        );
        process.exit(1);
      }

      if (certBuffer.length === 0) {
        console.error(chalk.red("❌ Certificate public key cannot be empty"));
        process.exit(1);
      }

      // Compute SHA-256 hash of the DER-encoded public key
      const hash = createHash("sha256").update(certBuffer).digest();
      const certHash = Array.from(hash);

      const signer = this.getSigner();
      const certAccountAddress = getCoordinatorCertificateAddress(signer);
      const slotLabel = slot === 0 ? "primary" : "secondary";

      this.displayAction("Setting coordinator certificate", `(${slotLabel} slot)`);

      // Show details before executing
      const detailsTable = createTableWithoutBorders();
      detailsTable.push(
        [chalk.gray("Coordinator:"), formatAddressWithLink(signer.toBase58(), this.network)],
        [
          chalk.gray("Certificate Account:"),
          formatAddressWithLink(certAccountAddress.toBase58(), this.network),
        ],
        [chalk.gray("Cert Hash (SHA-256):"), chalk.white(hash.toString("hex"))],
        [chalk.gray("Slot:"), chalk.white(slotLabel)],
        [chalk.gray("Input Size:"), chalk.white(`${certBuffer.length} bytes`)]
      );
      console.log(detailsTable.toString());

      await this.executeOrProposeInstructions(async () => {
        return [
          await setCoordinatorCertificateInstruction(
            this.coordinatorProgram,
            signer,
            certHash,
            slot
          ),
        ];
      }, `Set coordinator certificate (${slotLabel})`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Coordinator certificate (${slotLabel}) set`, false);
      }
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}
