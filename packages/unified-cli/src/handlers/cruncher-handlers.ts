import { PublicKey } from "@solana/web3.js";
import chalk from "chalk";
import {
  CruncherServiceWithContext,
  CrunchAccountServiceWithContext,
  CrunchModelsService,
  clientConfigFromProgram,
  DesiredState,
  HardwareType,
  formatMicroUsdcToUsdc,
} from "@crunchdao/sdk";
import {
  EnhancedBaseCommand,
  createTable,
  createTableWithoutBorders,
  formatAddressWithLink,
  tableHeader,
} from "@crunchdao/shared-cli";

export class CruncherCreateHandler extends EnhancedBaseCommand {
  private getCruncherService() {
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: async () => 0,
    });
  }

  async execute(name: string): Promise<void> {
    try {
      this.displayAction(`Creating cruncher "${name}"`);

      const cruncherService = this.getCruncherService();
      const signature = await cruncherService.createCruncher(name);

      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });
      const cruncherAddress = crunchAccountService.getCruncherAddress(this.getSigner());

      if (this.resolvedOptions.output === "json") {
        this.output({
          success: true,
          name,
          address: cruncherAddress.toBase58(),
          wallet: this.getSigner().toBase58(),
          signature,
        });
      } else {
        this.displayActionComplete(`Cruncher "${name}" created`, false);

        const table = createTableWithoutBorders();
        table.push(
          [chalk.gray("Name:"), chalk.white(name)],
          [chalk.gray("Address:"), formatAddressWithLink(cruncherAddress.toBase58(), this.network)],
          [chalk.gray("Wallet:"), formatAddressWithLink(this.getSigner().toBase58(), this.network)],
          [chalk.gray("Signature:"), formatAddressWithLink(signature, this.network)]
        );
        console.log(table.toString());
      }
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}

export class CruncherRegisterHandler extends EnhancedBaseCommand {
  private getCruncherService() {
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: async () => 0,
    });
  }

  async execute(crunchName: string, cruncherName: string): Promise<void> {
    try {
      this.displayAction(`Registering "${cruncherName}" for crunch "${crunchName}"`);

      const cruncherService = this.getCruncherService();
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const signature = await cruncherService.registerCruncher(crunchAddress, cruncherName);

      if (this.resolvedOptions.output === "json") {
        this.output({
          success: true,
          crunchName,
          cruncherName,
          crunchAddress: crunchAddress.toBase58(),
          signature,
        });
      } else {
        this.displayActionComplete(
          `Cruncher "${cruncherName}" registered for "${crunchName}"`,
          false
        );
        console.log(chalk.gray(`Signature: ${signature}\n`));
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class CruncherGetAddressHandler extends EnhancedBaseCommand {
  async execute(walletAddress: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const wallet = new PublicKey(walletAddress);
      const cruncherAddress = crunchAccountService.getCruncherAddress(wallet);

      if (this.resolvedOptions.output === "json") {
        this.output({
          walletAddress,
          cruncherAddress: cruncherAddress.toBase58(),
        });
      } else {
        console.log(cruncherAddress.toBase58());
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}

export class CruncherGetHandler extends EnhancedBaseCommand {
  async execute(walletAddress?: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const address = walletAddress || this.getSigner().toBase58();
      const wallet = new PublicKey(address);

      const cruncher = await crunchAccountService.getCruncher(wallet);

      if (this.resolvedOptions.output === "json") {
        this.output(cruncher);
      } else {
        console.log(chalk.cyan.bold("\n📋 Cruncher Details"));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTableWithoutBorders();
        table.push(
          [tableHeader("Name:"), chalk.white(cruncher.name)],
          [tableHeader("Address:"), formatAddressWithLink(cruncher.address, this.network)],
          [tableHeader("Wallet:"), formatAddressWithLink(address, this.network)]
        );
        console.log(table.toString());
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("Account does not exist")) {
        console.log(chalk.yellow("\n⚠️  Cruncher not found for this wallet"));
        console.log(chalk.gray("Create one with: crunch cruncher create <name>\n"));
      } else {
        this.handleError(error);
      }
    }
  }
}

export class CruncherGetClaimRecordHandler extends EnhancedBaseCommand {
  async execute(crunchName: string, cruncherWalletAddress: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const cruncherAddress = crunchAccountService.getCruncherAddress(
        new PublicKey(cruncherWalletAddress)
      );

      const claimRecord = await crunchAccountService.getPayoutClaimRecordForCruncher(
        crunchAddress,
        cruncherAddress
      );

      if (this.resolvedOptions.output === "json") {
        this.output({
          crunchName,
          cruncherWallet: cruncherWalletAddress,
          claimRecord: {
            address: claimRecord.address.toBase58(),
            cruncherIndex: claimRecord.account.cruncherIndex,
            bump: claimRecord.account.bump,
          },
        });
      } else {
        console.log(chalk.cyan.bold("\n📋 Claim Record"));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTableWithoutBorders();
        table.push(
          [tableHeader("Crunch:"), chalk.white(crunchName)],
          [tableHeader("Cruncher:"), formatAddressWithLink(cruncherWalletAddress, this.network)],
          [
            tableHeader("Record Address:"),
            formatAddressWithLink(claimRecord.address.toBase58(), this.network),
          ],
          [
            tableHeader("Cruncher Index:"),
            chalk.white(claimRecord.account.cruncherIndex.toString()),
          ]
        );
        console.log(table.toString());
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("Account does not exist")) {
        console.log(chalk.yellow("\n⚠️  Claim record not found"));
        console.log(chalk.gray("The cruncher may not be registered for this crunch.\n"));
      } else {
        this.handleError(error);
      }
    }
  }
}

export class CruncherGetClaimableCheckpointsHandler extends EnhancedBaseCommand {
  private getCruncherService() {
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: async () => 0,
    });
  }

  async execute(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const checkpoints = await cruncherService.getClaimableCheckpoints(crunchName);

      if (this.resolvedOptions.output === "json") {
        this.output({ crunchName, claimableCheckpoints: checkpoints });
      } else {
        if (checkpoints.length === 0) {
          console.log(chalk.yellow(`\n⚠️  No claimable checkpoints for "${crunchName}"\n`));
          return;
        }

        console.log(chalk.cyan.bold(`\n📋 Claimable Checkpoints for: ${crunchName}`));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTable({ colWidths: [10, 15, 20] });
        table.push([tableHeader("Index"), tableHeader("Amount"), tableHeader("Status")]);

        checkpoints.forEach((cp: any) => {
          table.push([
            chalk.white(cp.index?.toString() || "N/A"),
            chalk.green(formatMicroUsdcToUsdc(cp.amount || 0) + " USDC"),
            chalk.yellow("Claimable"),
          ]);
        });

        console.log(table.toString());
        console.log(chalk.gray(`\nClaim with: crunch cruncher claim ${crunchName}\n`));
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}

export class CruncherClaimHandler extends EnhancedBaseCommand {
  private getCruncherService() {
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: async () => 0,
    });
  }

  async execute(crunchName: string): Promise<void> {
    try {
      this.displayAction(`Claiming rewards from "${crunchName}"`);

      const cruncherService = this.getCruncherService();
      const result = await cruncherService.claimCheckpoints(crunchName);

      if (this.resolvedOptions.output === "json") {
        this.output({ success: true, crunchName, result });
      } else {
        this.displayActionComplete(`Rewards claimed from "${crunchName}"`, false);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

// Model subcommand handlers
export class ModelAddHandler extends EnhancedBaseCommand {
  private getCruncherService() {
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: async () => 0,
    });
  }

  async execute(
    crunchName: string,
    modelId: string,
    submissionId: string,
    resourceId: string,
    hardwareType: string,
    desiredState: string,
    skipSignature: boolean = false
  ): Promise<void> {
    try {
      this.displayAction(`Adding model "${modelId}" to "${crunchName}"`);

      const cruncherService = this.getCruncherService();

      // For now, use empty signature if skipping (in production, would need proper signing)
      const signature = skipSignature ? "" : "";

      const tx = await cruncherService.addModel(crunchName, modelId, signature, {
        submissionId,
        resourceId,
        hardwareType: hardwareType as HardwareType,
        desiredState: desiredState as DesiredState,
      });

      if (this.resolvedOptions.output === "json") {
        this.output({
          success: true,
          crunchName,
          modelId,
          submissionId,
          resourceId,
          hardwareType,
          desiredState,
          signature: tx,
        });
      } else {
        this.displayActionComplete(`Model "${modelId}" added to "${crunchName}"`, false);
        console.log(chalk.gray(`Signature: ${tx}\n`));
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class ModelUpdateHandler extends EnhancedBaseCommand {
  private getCruncherService() {
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: async () => 0,
    });
  }

  async execute(
    crunchName: string,
    modelId: string,
    updateData: string,
    skipSignature: boolean = false
  ): Promise<void> {
    try {
      this.displayAction(`Updating model "${modelId}"`);

      const cruncherService = this.getCruncherService();
      const argsToUpdate = JSON.parse(updateData);

      // For now, use empty signature if skipping
      const signature = skipSignature ? "" : "";

      const tx = await cruncherService.updateModel(crunchName, modelId, signature, {
        submissionId: argsToUpdate.submissionId ?? null,
        resourceId: argsToUpdate.resourceId ?? null,
        hardwareType: argsToUpdate.hardwareType as HardwareType,
        desiredState: argsToUpdate.desiredState as DesiredState,
      });

      if (this.resolvedOptions.output === "json") {
        this.output({ success: true, crunchName, modelId, updated: argsToUpdate, signature: tx });
      } else {
        this.displayActionComplete(`Model "${modelId}" updated`, false);
        console.log(chalk.gray(`Signature: ${tx}\n`));
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class ModelGetHandler extends EnhancedBaseCommand {
  async execute(modelId: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const cruncher = await crunchAccountService.getCruncher(this.getSigner());
      const model = await crunchAccountService.getModel(new PublicKey(cruncher.address), modelId);

      if (this.resolvedOptions.output === "json") {
        this.output(model);
      } else {
        console.log(chalk.cyan.bold(`\n📋 Model: ${modelId}`));
        console.log(chalk.gray("═".repeat(60)));

        const table = createTableWithoutBorders();
        table.push(
          [tableHeader("ID:"), chalk.white(model.id)],
          [tableHeader("Address:"), formatAddressWithLink(model.address, this.network)],
          [tableHeader("Submission ID:"), chalk.white(model.submissionId || "N/A")],
          [tableHeader("Resource ID:"), chalk.white(model.resourceId || "N/A")],
          [tableHeader("State:"), chalk.white(model.state || "N/A")]
        );
        console.log(table.toString());
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}

export class ModelGetCrunchModelsHandler extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    try {
      const crunchAccountService = CrunchAccountServiceWithContext({
        program: this.coordinatorProgram,
      });

      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunchModelsService = new CrunchModelsService(
        crunchAddress,
        clientConfigFromProgram(this.coordinatorProgram)
      );
      const models = await crunchModelsService.getCrunchModels();

      if (this.resolvedOptions.output === "json") {
        this.output({
          crunchName,
          models: models.map((m) => ({
            modelKey: m.modelKey.toBase58(),
            cruncherIndex: m.cruncherIndex,
            desiredState: m.desiredState,
          })),
        });
      } else {
        console.log(chalk.cyan.bold(`\n📋 Models in "${crunchName}"`));
        console.log(chalk.gray("═".repeat(80)));

        if (models.length === 0) {
          console.log(chalk.yellow("No models registered yet.\n"));
          return;
        }

        const table = createTable({ colWidths: [5, 50, 15, 15] });
        table.push([
          tableHeader("#"),
          tableHeader("Model Key"),
          tableHeader("Cruncher Idx"),
          tableHeader("State"),
        ]);

        models.forEach((model, index) => {
          table.push([
            chalk.white((index + 1).toString()),
            formatAddressWithLink(model.modelKey.toBase58(), this.network),
            chalk.white(model.cruncherIndex.toString()),
            chalk.cyan(model.desiredState),
          ]);
        });

        console.log(table.toString());
        console.log(chalk.gray(`\nTotal: ${models.length} models\n`));
      }
    } catch (error) {
      this.handleError(error);
    }
  }
}
