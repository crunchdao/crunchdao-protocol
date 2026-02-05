import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { getCoordinatorCertificate, getCoordinatorCertificateAddress } from "@crunchdao/sdk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

const ZERO_HASH = Buffer.alloc(32).toString("hex");

export class GetCertificateCommand extends BaseCommand {
  async execute(owner?: string): Promise<void> {
    try {
      const ownerAddress = owner ? owner : this.provider.wallet.publicKey.toBase58();
      const ownerPubkey = new PublicKey(ownerAddress);

      const certAccountAddress = getCoordinatorCertificateAddress(ownerPubkey);
      const cert = await getCoordinatorCertificate(this.coordinatorProgram, ownerPubkey);

      if (this.resolvedOptions.output === "json") {
        if (!cert) {
          this.output({
            configured: false,
            address: certAccountAddress.toBase58(),
            coordinator: ownerAddress,
          });
        } else {
          const primaryHash = Buffer.from(cert.certHash).toString("hex");
          const secondaryHash = Buffer.from(cert.certHashSecondary).toString("hex");

          this.output({
            configured: true,
            address: certAccountAddress.toBase58(),
            coordinator: cert.coordinator.toBase58(),
            primaryCertHash: primaryHash,
            primaryUpdatedAt: cert.primaryUpdatedAt.toString(),
            secondaryCertHash: secondaryHash !== ZERO_HASH ? secondaryHash : null,
            secondaryUpdatedAt:
              secondaryHash !== ZERO_HASH ? cert.secondaryUpdatedAt.toString() : null,
          });
        }
      } else {
        console.log(chalk.bold("\n🔐 Coordinator Certificate\n"));

        if (!cert) {
          const table = createTableWithoutBorders();
          table.push(
            [chalk.gray("Status:"), chalk.yellow("Not configured")],
            [
              chalk.gray("Account Address:"),
              formatAddressWithLink(certAccountAddress.toBase58(), this.network),
            ],
            [chalk.gray("Coordinator:"), formatAddressWithLink(ownerAddress, this.network)]
          );
          console.log(table.toString());
          console.log(
            chalk.gray("\nUse 'set-certificate <base64-der-pubkey>' to configure a certificate.\n")
          );
        } else {
          const primaryHash = Buffer.from(cert.certHash).toString("hex");
          const secondaryHash = Buffer.from(cert.certHashSecondary).toString("hex");
          const hasSecondary = secondaryHash !== ZERO_HASH;

          const table = createTableWithoutBorders();
          table.push(
            [chalk.gray("Status:"), chalk.green("Configured")],
            [
              chalk.gray("Account Address:"),
              formatAddressWithLink(certAccountAddress.toBase58(), this.network),
            ],
            [
              chalk.gray("Coordinator:"),
              formatAddressWithLink(cert.coordinator.toBase58(), this.network),
            ],
            [chalk.gray("Primary Cert Hash:"), chalk.white(primaryHash)],
            [
              chalk.gray("Primary Updated At:"),
              chalk.white(new Date(cert.primaryUpdatedAt.toNumber() * 1000).toISOString()),
            ]
          );

          if (hasSecondary) {
            table.push(
              [chalk.gray("Secondary Cert Hash:"), chalk.white(secondaryHash)],
              [
                chalk.gray("Secondary Updated At:"),
                chalk.white(new Date(cert.secondaryUpdatedAt.toNumber() * 1000).toISOString()),
              ]
            );
          } else {
            table.push([chalk.gray("Secondary Cert:"), chalk.yellow("Not set")]);
          }

          console.log(table.toString());
        }
        console.log();
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}
