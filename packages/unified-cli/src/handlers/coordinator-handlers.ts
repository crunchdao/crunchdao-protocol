import { PublicKey } from "@solana/web3.js";
import chalk from "chalk";
import {
  getAllCoordinators,
  getCoordinator,
  getCoordinatorPoolData,
  registerCoordinatorInstruction,
  getCoordinatorAddress,
  getCoordinatorCertificateAddress,
  getCoordinatorConfig,
  getCoordinatorConfigAddress,
  getCoordinatorCertificate,
  resetHotkeyInstruction,
  setEmissionConfigInstruction,
  setCoordinatorCertificateInstruction,
} from "@crunchdao/sdk";
import { createHash } from "crypto";
import {
  EnhancedBaseCommand,
  createTable,
  createTableWithoutBorders,
  formatAddressWithLink,
  tableHeader,
} from "@crunchdao/shared-cli";

const FRAC_64_MULTIPLIER = 1_000_000_000n;

export class CoordinatorListHandler extends EnhancedBaseCommand {
  async execute(): Promise<void> {
    try {
      const coordinators = await getAllCoordinators(this.coordinatorProgram);

      if (coordinators.length === 0) {
        console.log(chalk.yellow("\n⚠️  No coordinators found"));
        return;
      }

      if (this.resolvedOptions.output === "json") {
        this.output({
          total: coordinators.length,
          coordinators: coordinators.map((coord, index) => ({
            index: index + 1,
            name: coord.account.name,
            state: Object.keys(coord.account.state)[0],
            owner: coord.account.owner.toBase58(),
            address: coord.publicKey.toBase58(),
          })),
        });
      } else {
        console.log(chalk.cyan.bold(`\n👥 Coordinators (${coordinators.length} found)`));
        console.log(chalk.gray("═".repeat(80)));

        const table = createTable({
          head: [
            tableHeader("#"),
            tableHeader("Name"),
            tableHeader("State"),
            tableHeader("Owner"),
            tableHeader("Address"),
          ],
          colWidths: [4, 25, 12, 25, 25],
        });

        coordinators.forEach((coord, index) => {
          const state = Object.keys(coord.account.state)[0];
          table.push([
            chalk.white((index + 1).toString()),
            chalk.white(coord.account.name),
            this.formatState(state),
            formatAddressWithLink(coord.account.owner.toBase58(), this.network),
            formatAddressWithLink(coord.publicKey.toBase58(), this.network),
          ]);
        });

        console.log(table.toString());
      }
    } catch (error) {
      this.handleError(error);
    }
  }

  private formatState(state: string): string {
    switch (state.toLowerCase()) {
      case "active":
        return chalk.green("🟢 Active");
      case "pending":
        return chalk.yellow("🟡 Pending");
      case "approved":
        return chalk.green("✅ Approved");
      case "inactive":
        return chalk.red("🔴 Inactive");
      default:
        return chalk.white(`⚪ ${state}`);
    }
  }
}

export class CoordinatorRegisterHandler extends EnhancedBaseCommand {
  async execute(name: string): Promise<void> {
    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await registerCoordinatorInstruction(this.coordinatorProgram, name, this.getSigner()),
        ];
      }, `Register coordinator "${name}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Coordinator "${name}" registered`, false);

        const coordinatorAddress = getCoordinatorAddress(this.getSigner());

        const table = createTableWithoutBorders();
        table.push(
          [
            chalk.gray("Coordinator Address:"),
            formatAddressWithLink(coordinatorAddress.toBase58(), this.network),
          ],
          [chalk.gray("Owner:"), formatAddressWithLink(this.getSigner().toBase58(), this.network)],
          [chalk.gray("Status:"), chalk.yellow("Pending Approval")]
        );
        console.log(table.toString());
        console.log(
          chalk.gray("\nThe coordinator must be approved by admin before it can create crunches.\n")
        );
      }
    } catch (error) {
      this.handleRegisterError(name, error);
    }
  }

  private handleRegisterError(name: string, error: any): never {
    if (
      error.transactionLogs?.some(
        (log: string) => log.includes("already in use") && log.includes("Allocate: account Address")
      )
    ) {
      const customError = this.createEnhancedError(
        `Coordinator already registered for this wallet`,
        "CoordinatorAlreadyRegisteredError",
        "COORDINATOR_ALREADY_REGISTERED",
        { coordinatorName: name },
        error
      );
      return this.handleError(customError);
    }
    return this.handleTransactionError(error);
  }
}

export class CoordinatorGetHandler extends EnhancedBaseCommand {
  async execute(owner?: string): Promise<void> {
    try {
      const ownerAddress = owner || this.getSigner().toBase58();
      const ownerPubkey = new PublicKey(ownerAddress);

      const coordinator = await getCoordinator(this.coordinatorProgram, ownerPubkey);

      let poolInfo: any = { registered: false };
      try {
        const poolData = await getCoordinatorPoolData(this.coordinatorPoolProgram);
        const coordinatorIndex = poolData.coordinators.findIndex((c) => c.equals(ownerPubkey));

        if (coordinatorIndex !== -1) {
          const emissionConfig = poolData.coordinatorEmissionsConfig[coordinatorIndex];
          poolInfo = {
            registered: true,
            index: coordinatorIndex,
            emissionConfig: {
              coordinatorPct: `${
                (Number(emissionConfig.coordinatorPct) / Number(FRAC_64_MULTIPLIER)) * 100
              }%`,
              stakerPct: `${
                (Number(emissionConfig.stakerPct) / Number(FRAC_64_MULTIPLIER)) * 100
              }%`,
              crunchFundPct: `${
                (Number(emissionConfig.crunchFundPct) / Number(FRAC_64_MULTIPLIER)) * 100
              }%`,
            },
          };
        }
      } catch {
        // Pool data not available
      }

      if (this.resolvedOptions.output === "json") {
        this.output({ ...coordinator, pool: poolInfo });
      } else {
        console.log(chalk.cyan.bold("\n📋 Coordinator Details"));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTableWithoutBorders();
        table.push(
          [tableHeader("Name:"), chalk.white(coordinator.name)],
          [tableHeader("Address:"), formatAddressWithLink(coordinator.address, this.network)],
          [tableHeader("Owner:"), formatAddressWithLink(coordinator.owner, this.network)],
          [tableHeader("State:"), chalk.white(coordinator.state)],
          [
            tableHeader("Pool Registered:"),
            poolInfo.registered ? chalk.green("Yes") : chalk.yellow("No"),
          ]
        );

        if (poolInfo.registered && poolInfo.emissionConfig) {
          table.push(
            [tableHeader("Coordinator %:"), chalk.white(poolInfo.emissionConfig.coordinatorPct)],
            [tableHeader("Staker %:"), chalk.white(poolInfo.emissionConfig.stakerPct)],
            [tableHeader("Crunch Fund %:"), chalk.white(poolInfo.emissionConfig.crunchFundPct)]
          );
        }

        console.log(table.toString());
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}

export class CoordinatorGetConfigHandler extends EnhancedBaseCommand {
  async execute(): Promise<void> {
    try {
      const config = await getCoordinatorConfig(this.coordinatorProgram);
      const configAddress = getCoordinatorConfigAddress(this.coordinatorProgram);

      if (this.resolvedOptions.output === "json") {
        this.output({
          address: configAddress.toBase58(),
          coordinatorAdminAuthority: config.coordinatorAdminAuthority.toBase58(),
          usdcMint: config.usdcMint.toBase58(),
          burnMarginPercentage: config.burnMarginPercentage,
          foundationMarginPercentage: config.foundationMarginPercentage,
          claimExpirySeconds: config.claimExpirySeconds,
          foundationWallet: config.foundationWallet.toBase58(),
          proposedCoordinatorAdminAuthority:
            config.proposedCoordinatorAdminAuthority?.toBase58() || null,
        });
      } else {
        console.log(chalk.cyan.bold("\n⚙️  Coordinator Config"));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTableWithoutBorders();
        table.push(
          [
            tableHeader("Config Address:"),
            formatAddressWithLink(configAddress.toBase58(), this.network),
          ],
          [
            tableHeader("Admin Authority:"),
            formatAddressWithLink(config.coordinatorAdminAuthority.toBase58(), this.network),
          ],
          [
            tableHeader("USDC Mint:"),
            formatAddressWithLink(config.usdcMint.toBase58(), this.network),
          ],
          [tableHeader("Burn Margin %:"), chalk.white(config.burnMarginPercentage.toString())],
          [
            tableHeader("Foundation Margin %:"),
            chalk.white(config.foundationMarginPercentage.toString()),
          ],
          [tableHeader("Claim Expiry (sec):"), chalk.white(config.claimExpirySeconds.toString())],
          [
            tableHeader("Foundation Wallet:"),
            formatAddressWithLink(config.foundationWallet.toBase58(), this.network),
          ]
        );

        console.log(table.toString());
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}

export class CoordinatorResetHotkeyHandler extends EnhancedBaseCommand {
  async execute(): Promise<void> {
    try {
      await this.executeOrProposeInstructions(async () => {
        return [await resetHotkeyInstruction(this.coordinatorProgram, this.getSigner())];
      }, "Reset coordinator hotkey");

      if (!this.isMultisigMode()) {
        this.displayActionComplete("Hotkey reset successfully", false);
      }
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}

export class CoordinatorSetEmissionConfigHandler extends EnhancedBaseCommand {
  async execute(coordinatorPct: string, stakerPct: string, crunchFundPct: string): Promise<void> {
    const coordPct = parseInt(coordinatorPct);
    const stakePct = parseInt(stakerPct);
    const fundPct = parseInt(crunchFundPct);

    if (coordPct + stakePct + fundPct !== 100) {
      console.log(chalk.red("Error: Percentages must sum to 100"));
      return;
    }

    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await setEmissionConfigInstruction(
            this.coordinatorPoolProgram,
            this.getSigner(),
            coordPct,
            stakePct,
            fundPct
          ),
        ];
      }, `Set emission config: ${coordPct}% / ${stakePct}% / ${fundPct}%`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete("Emission config set successfully", false);
        console.log(
          chalk.gray(`Coordinator: ${coordPct}%, Staker: ${stakePct}%, Crunch Fund: ${fundPct}%\n`)
        );
      }
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}

const ZERO_HASH = Buffer.alloc(32).toString("hex");

export class CoordinatorSetCertificateHandler extends EnhancedBaseCommand {
  async execute(certPubkeyDer: string, slotStr?: string): Promise<void> {
    try {
      const slot = slotStr ? parseInt(slotStr) : 0;
      if (slot !== 0 && slot !== 1) {
        console.log(chalk.red("Error: Slot must be 0 (primary) or 1 (secondary)"));
        return;
      }

      let certBuffer: Buffer;
      try {
        certBuffer = Buffer.from(certPubkeyDer, "base64");
      } catch {
        console.log(
          chalk.red(
            "Error: Invalid base64 input. Provide the certificate public key in base64 DER format."
          )
        );
        return;
      }

      if (certBuffer.length === 0) {
        console.log(chalk.red("Error: Certificate public key cannot be empty"));
        return;
      }

      const hash = createHash("sha256").update(certBuffer).digest();
      const certHash = Array.from(hash);
      const signer = this.getSigner();
      const slotLabel = slot === 0 ? "primary" : "secondary";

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
        console.log(chalk.gray(`Cert Hash: ${hash.toString("hex")}\n`));
      }
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}

export class CoordinatorGetCertificateHandler extends EnhancedBaseCommand {
  async execute(owner?: string): Promise<void> {
    try {
      const ownerAddress = owner || this.getSigner().toBase58();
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
        console.log(chalk.cyan.bold("\n🔐 Coordinator Certificate"));
        console.log(chalk.gray("═".repeat(60)));

        if (!cert) {
          const table = createTableWithoutBorders();
          table.push(
            [tableHeader("Status:"), chalk.yellow("Not configured")],
            [
              tableHeader("Account:"),
              formatAddressWithLink(certAccountAddress.toBase58(), this.network),
            ],
            [tableHeader("Coordinator:"), formatAddressWithLink(ownerAddress, this.network)]
          );
          console.log(table.toString());
        } else {
          const primaryHash = Buffer.from(cert.certHash).toString("hex");
          const secondaryHash = Buffer.from(cert.certHashSecondary).toString("hex");
          const hasSecondary = secondaryHash !== ZERO_HASH;

          const table = createTableWithoutBorders();
          table.push(
            [tableHeader("Status:"), chalk.green("Configured")],
            [
              tableHeader("Account:"),
              formatAddressWithLink(certAccountAddress.toBase58(), this.network),
            ],
            [
              tableHeader("Coordinator:"),
              formatAddressWithLink(cert.coordinator.toBase58(), this.network),
            ],
            [tableHeader("Primary Hash:"), chalk.white(primaryHash)],
            [
              tableHeader("Primary Updated:"),
              chalk.white(new Date(cert.primaryUpdatedAt.toNumber() * 1000).toISOString()),
            ]
          );

          if (hasSecondary) {
            table.push(
              [tableHeader("Secondary Hash:"), chalk.white(secondaryHash)],
              [
                tableHeader("Secondary Updated:"),
                chalk.white(new Date(cert.secondaryUpdatedAt.toNumber() * 1000).toISOString()),
              ]
            );
          } else {
            table.push([tableHeader("Secondary Cert:"), chalk.yellow("Not set")]);
          }

          console.log(table.toString());
        }
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}
