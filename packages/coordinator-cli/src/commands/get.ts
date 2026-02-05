import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import {
  getCoordinator,
  getCoordinatorPoolData,
  getCoordinatorAddress,
  getCoordinatorCertificate,
  getCoordinatorCertificateAddress,
} from "@crunchdao/sdk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

// FRAC_64_MULTIPLIER from the coordinator pool program (9 decimal places)
const FRAC_64_MULTIPLIER = 1_000_000_000n;

// Hotkey seed constant (matches the program)
const SMP_HOTKEY_SEED = "smp_hotkey";

const ZERO_HASH = Buffer.alloc(32).toString("hex");

export class GetCommand extends BaseCommand {
  async execute(owner?: string): Promise<void> {
    try {
      const ownerAddress = owner ? owner : this.provider.wallet.publicKey.toBase58();
      const ownerPubkey = new PublicKey(ownerAddress);

      // Get coordinator data
      const coordinator = await getCoordinator(this.coordinatorProgram, ownerPubkey);

      // Get coordinator pool data to check registration
      const poolData = await getCoordinatorPoolData(this.coordinatorPoolProgram);

      // Check if coordinator is registered in pool
      const coordinatorIndex = poolData.coordinators.findIndex((c) => c.equals(ownerPubkey));
      const isRegistered = coordinatorIndex !== -1;

      // Get coordinator address
      const coordinatorAddress = getCoordinatorAddress(ownerPubkey);

      // Get hotkey info
      const [hotkeyPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from(SMP_HOTKEY_SEED), ownerPubkey.toBuffer()],
        this.coordinatorProgram.programId
      );
      const hotkey = await this.coordinatorProgram.account.smpHotkey.fetchNullable(hotkeyPDA);

      // Get certificate info
      const cert = await getCoordinatorCertificate(this.coordinatorProgram, ownerPubkey);
      const certAccountAddress = getCoordinatorCertificateAddress(ownerPubkey);

      // Check if output format is JSON
      if (this.resolvedOptions.output === "json") {
        // Build output object for JSON
        const output: any = {
          ...coordinator,
          coordinatorAddress: coordinatorAddress.toBase58(),
          pool: {
            registered: isRegistered,
          },
          hotkey: hotkey
            ? {
                configured: true,
                hotkey: hotkey.hotkey.toBase58(),
                account: hotkeyPDA.toBase58(),
              }
            : {
                configured: false,
              },
          certificate: cert
            ? (() => {
                const primaryHash = Buffer.from(cert.certHash).toString("hex");
                const secondaryHash = Buffer.from(cert.certHashSecondary).toString("hex");
                return {
                  configured: true,
                  account: certAccountAddress.toBase58(),
                  primaryCertHash: primaryHash,
                  primaryUpdatedAt: cert.primaryUpdatedAt.toString(),
                  secondaryCertHash: secondaryHash !== ZERO_HASH ? secondaryHash : null,
                  secondaryUpdatedAt:
                    secondaryHash !== ZERO_HASH ? cert.secondaryUpdatedAt.toString() : null,
                };
              })()
            : {
                configured: false,
                account: certAccountAddress.toBase58(),
              },
        };

        // If registered, add emission config
        if (isRegistered) {
          const emissionConfig = poolData.coordinatorEmissionsConfig[coordinatorIndex];

          // Convert to percentages for display
          const coordinatorPct =
            (Number(emissionConfig.coordinatorPct) / Number(FRAC_64_MULTIPLIER)) * 100;
          const stakerPct = (Number(emissionConfig.stakerPct) / Number(FRAC_64_MULTIPLIER)) * 100;
          const crunchFundPct =
            (Number(emissionConfig.crunchFundPct) / Number(FRAC_64_MULTIPLIER)) * 100;

          output.pool.index = coordinatorIndex;
          output.pool.emissionConfig = {
            coordinatorPct: `${coordinatorPct}%`,
            stakerPct: `${stakerPct}%`,
            crunchFundPct: `${crunchFundPct}%`,
            raw: {
              coordinatorPct: emissionConfig.coordinatorPct.toString(),
              stakerPct: emissionConfig.stakerPct.toString(),
              crunchFundPct: emissionConfig.crunchFundPct.toString(),
            },
          };
        }

        this.output(output);
      } else {
        // Human-readable format
        console.log(chalk.bold("\n📋 Coordinator Details\n"));

        // Format state with color
        const stateStr = Object.keys(coordinator.state)[0];
        const stateFormatted =
          stateStr === "approved"
            ? chalk.green("Approved")
            : stateStr === "pending"
            ? chalk.yellow("Pending")
            : stateStr === "rejected"
            ? chalk.red("Rejected")
            : chalk.gray(stateStr);

        const table = createTableWithoutBorders();
        table.push(
          [chalk.gray("Name:"), chalk.white(coordinator.name)],
          [chalk.gray("State:"), stateFormatted],
          [
            chalk.gray("Address:"),
            formatAddressWithLink(coordinatorAddress.toBase58(), this.network),
          ],
          [chalk.gray("Owner:"), formatAddressWithLink(ownerPubkey.toBase58(), this.network)]
        );
        console.log(table.toString());

        // Hotkey info
        console.log(chalk.bold("\n🔑 Hotkey\n"));
        const hotkeyTable = createTableWithoutBorders();
        if (hotkey) {
          hotkeyTable.push(
            [chalk.gray("Status:"), chalk.green("Configured")],
            [chalk.gray("Hotkey:"), formatAddressWithLink(hotkey.hotkey.toBase58(), this.network)],
            [chalk.gray("Account:"), formatAddressWithLink(hotkeyPDA.toBase58(), this.network)]
          );
        } else {
          hotkeyTable.push([chalk.gray("Status:"), chalk.yellow("Not configured")]);
        }
        console.log(hotkeyTable.toString());

        // Certificate info
        console.log(chalk.bold("\n🔐 Certificate\n"));
        const certTable = createTableWithoutBorders();
        if (cert) {
          const primaryHash = Buffer.from(cert.certHash).toString("hex");
          const secondaryHash = Buffer.from(cert.certHashSecondary).toString("hex");
          const hasSecondary = secondaryHash !== ZERO_HASH;

          certTable.push(
            [chalk.gray("Status:"), chalk.green("Configured")],
            [
              chalk.gray("Account:"),
              formatAddressWithLink(certAccountAddress.toBase58(), this.network),
            ],
            [chalk.gray("Primary Hash:"), chalk.white(primaryHash)],
            [
              chalk.gray("Primary Updated:"),
              chalk.white(new Date(cert.primaryUpdatedAt.toNumber() * 1000).toISOString()),
            ]
          );
          if (hasSecondary) {
            certTable.push(
              [chalk.gray("Secondary Hash:"), chalk.white(secondaryHash)],
              [
                chalk.gray("Secondary Updated:"),
                chalk.white(new Date(cert.secondaryUpdatedAt.toNumber() * 1000).toISOString()),
              ]
            );
          } else {
            certTable.push([chalk.gray("Secondary Cert:"), chalk.yellow("Not set")]);
          }
        } else {
          certTable.push([chalk.gray("Status:"), chalk.yellow("Not configured")]);
        }
        console.log(certTable.toString());

        // Pool registration info
        console.log(chalk.bold("\n🏊 Pool Registration\n"));
        const poolTable = createTableWithoutBorders();
        poolTable.push([
          chalk.gray("Registered:"),
          isRegistered ? chalk.green("Yes") : chalk.red("No"),
        ]);

        if (isRegistered) {
          const emissionConfig = poolData.coordinatorEmissionsConfig[coordinatorIndex];

          // Convert to percentages for display
          const coordinatorPct =
            (Number(emissionConfig.coordinatorPct) / Number(FRAC_64_MULTIPLIER)) * 100;
          const stakerPct = (Number(emissionConfig.stakerPct) / Number(FRAC_64_MULTIPLIER)) * 100;
          const crunchFundPct =
            (Number(emissionConfig.crunchFundPct) / Number(FRAC_64_MULTIPLIER)) * 100;

          poolTable.push(
            [chalk.gray("Pool Index:"), chalk.white(coordinatorIndex.toString())],
            [chalk.gray("Coordinator %:"), chalk.white(`${coordinatorPct.toFixed(2)}%`)],
            [chalk.gray("Staker %:"), chalk.white(`${stakerPct.toFixed(2)}%`)],
            [chalk.gray("Crunch Fund %:"), chalk.white(`${crunchFundPct.toFixed(2)}%`)]
          );
        }
        console.log(poolTable.toString());
        console.log(); // Empty line at the end
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}
