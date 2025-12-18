import chalk from "chalk";
import * as fs from "fs";
import * as readline from "readline";
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";
import { BN } from "@coral-xyz/anchor";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";
import { createTable, formatAddressWithLink } from "@crunchdao/shared-cli";
import { COORDINATOR_POOL_CONFIG, getCoordinatorAddress } from "@crunchdao/sdk";

interface EmissionData {
  crunch: string;
  crunchEmission: Record<string, number>;
  computeProvider: Record<string, number>;
  dataProvider: Record<string, number>;
}

const ADDRESS_INDEX_MAP_ITEM_SEED = "address_index_map_item";

export class EmissionCheckpointCommand extends EnhancedBaseCommand {
  private async promptUserConfirmation(message: string): Promise<boolean> {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });

    return new Promise((resolve) => {
      rl.question(`${message} (y/N): `, (answer) => {
        rl.close();
        resolve(answer.toLowerCase() === "y" || answer.toLowerCase() === "yes");
      });
    });
  }

  private readEmissionJsonFile(filePath: string): EmissionData {
    if (!fs.existsSync(filePath)) {
      const customError = this.createEnhancedError(
        `Emission file "${filePath}" does not exist`,
        "EmissionFileNotFoundError",
        "EMISSION_FILE_NOT_FOUND",
        {
          filePath,
          suggestion: "Check the file path and ensure the emission file exists",
        }
      );
      this.handleError(customError);
    }

    try {
      const fileContent = fs.readFileSync(filePath, "utf-8");
      const data = JSON.parse(fileContent) as EmissionData;

      // Validate the structure
      if (!data.crunch || typeof data.crunch !== "string") {
        throw new Error("Missing or invalid 'crunch' field");
      }

      if (!data.crunchEmission || typeof data.crunchEmission !== "object") {
        throw new Error("Missing or invalid 'crunchEmission' field");
      }

      if (!data.computeProvider || typeof data.computeProvider !== "object") {
        throw new Error("Missing or invalid 'computeProvider' field");
      }

      if (!data.dataProvider || typeof data.dataProvider !== "object") {
        throw new Error("Missing or invalid 'dataProvider' field");
      }

      return data;
    } catch (error) {
      const customError = this.createEnhancedError(
        `Failed to parse emission file: ${error instanceof Error ? error.message : String(error)}`,
        "InvalidEmissionFileError",
        "INVALID_EMISSION_FILE_FORMAT",
        {
          filePath,
          error: error instanceof Error ? error.message : String(error),
          expectedFormat:
            "JSON object with fields: { crunch: string, crunchEmission: Record<string, number>, computeProvider: Record<string, number>, dataProvider: Record<string, number> }",
          suggestion: "Check the emission file format and ensure all required fields are present",
        },
        error
      );
      this.handleError(customError);
    }
  }

  private displayEmissionPreview(data: EmissionData): void {
    console.log(chalk.cyan.bold("\nEmission Checkpoint Preview"));
    console.log(chalk.gray("═".repeat(80)));

    // Crunch info
    console.log(chalk.yellow.bold("\nCrunch:"));
    console.log(`  ${formatAddressWithLink(data.crunch, this.network)}`);

    // Cruncher emissions
    if (Object.keys(data.crunchEmission).length > 0) {
      console.log(chalk.yellow.bold("\nCruncher Emissions:"));
      const cruncherTable = createTable({ colWidths: [5, 50, 15] });
      cruncherTable.push([
        chalk.yellow("#"),
        chalk.yellow("Cruncher Wallet"),
        chalk.yellow("Percentage"),
      ]);

      Object.entries(data.crunchEmission).forEach(([walletAddress, percentage], i) => {
        cruncherTable.push([
          chalk.white((i + 1).toString()),
          formatAddressWithLink(walletAddress, this.network),
          chalk.green(`${(percentage * 100).toFixed(2)}%`),
        ]);
      });

      console.log(cruncherTable.toString());
    }

    // Compute provider emissions
    if (Object.keys(data.computeProvider).length > 0) {
      console.log(chalk.yellow.bold("\nCompute Provider Emissions:"));
      const computeTable = createTable({ colWidths: [5, 50, 15] });
      computeTable.push([chalk.yellow("#"), chalk.yellow("Provider"), chalk.yellow("Percentage")]);

      Object.entries(data.computeProvider).forEach(([address, percentage], i) => {
        computeTable.push([
          chalk.white((i + 1).toString()),
          formatAddressWithLink(address, this.network),
          chalk.green(`${(percentage * 100).toFixed(2)}%`),
        ]);
      });

      console.log(computeTable.toString());
    }

    // Data provider emissions
    if (Object.keys(data.dataProvider).length > 0) {
      console.log(chalk.yellow.bold("\nData Provider Emissions:"));
      const dataTable = createTable({ colWidths: [5, 50, 15] });
      dataTable.push([chalk.yellow("#"), chalk.yellow("Provider"), chalk.yellow("Percentage")]);

      Object.entries(data.dataProvider).forEach(([address, percentage], i) => {
        dataTable.push([
          chalk.white((i + 1).toString()),
          formatAddressWithLink(address, this.network),
          chalk.green(`${(percentage * 100).toFixed(2)}%`),
        ]);
      });

      console.log(dataTable.toString());
    }

    console.log(chalk.gray("\n" + "═".repeat(80)));
  }

  private convertPercentagesToRewards(
    percentages: Record<string, number>,
    totalReward: number
  ): Record<string, number> {
    const rewards: Record<string, number> = {};

    // Validate percentages sum to 1.0
    const totalPercentage = Object.values(percentages).reduce((sum, pct) => sum + pct, 0);
    if (Math.abs(totalPercentage - 1.0) > 0.001) {
      throw new Error(
        `Percentages must sum to 1.0 (100%), got ${(totalPercentage * 100).toFixed(2)}%`
      );
    }

    for (const [key, percentage] of Object.entries(percentages)) {
      rewards[key] = Math.floor(totalReward * percentage);
    }

    return rewards;
  }

  async add(emissionFilePath: string, totalReward?: number): Promise<void> {
    try {
      // Read and parse the emission file
      console.log(chalk.cyan("📄 Reading emission file..."));
      const emissionData = this.readEmissionJsonFile(emissionFilePath);
      console.log(chalk.green(`✅ Loaded emission data for crunch: ${emissionData.crunch}`));

      // Display preview
      if (!this.resolvedOptions.quiet) {
        this.displayEmissionPreview(emissionData);

        const confirmed = await this.promptUserConfirmation(
          chalk.yellow("\nDo you want to add this emission checkpoint to the coordinator pool?")
        );

        if (!confirmed) {
          console.log(chalk.gray("\nEmission checkpoint creation cancelled by user."));
          return;
        }
      }

      // Convert percentages to actual rewards if totalReward is provided
      let cruncherRewardsMap = emissionData.crunchEmission;
      let computeProviderRewardsMap = emissionData.computeProvider;
      let dataProviderRewardsMap = emissionData.dataProvider;

      if (totalReward !== undefined && totalReward > 0) {
        console.log(chalk.cyan(`🔄 Converting percentages to rewards (total: ${totalReward})...`));

        // For crunchers, we need to use the keys as indices
        // For providers, we use the keys as addresses
        cruncherRewardsMap = this.convertPercentagesToRewards(
          emissionData.crunchEmission,
          totalReward
        );
        computeProviderRewardsMap = this.convertPercentagesToRewards(
          emissionData.computeProvider,
          totalReward
        );
        dataProviderRewardsMap = this.convertPercentagesToRewards(
          emissionData.dataProvider,
          totalReward
        );
      }

      // Prepare instruction arguments
      const crunchPubkey = new PublicKey(emissionData.crunch);

      // Map wallet addresses to cruncher indices using CheckpointClaimRecord PDAs
      console.log(chalk.cyan("🔍 Mapping cruncher addresses to indices..."));

      const crunchers: {
        claimRecordIndex: number;
        reward: number;
        claimRecordPda: PublicKey;
        cruncherWallet: PublicKey;
        addressIndexMapItem: PublicKey;
        needsMapping: boolean;
        mapIndex: number | null;
      }[] = [];
      for (const [walletAddress, reward] of Object.entries(cruncherRewardsMap)) {
        const cruncherWallet = new PublicKey(walletAddress);

        // Derive the Cruncher PDA
        const [cruncherPDA] = PublicKey.findProgramAddressSync(
          [Buffer.from("cruncher"), cruncherWallet.toBuffer()],
          this.coordinatorProgram.programId
        );

        // Derive the CheckpointClaimRecord PDA
        const [checkpointClaimRecordPDA] = PublicKey.findProgramAddressSync(
          [
            Buffer.from("payout_checkpoint_claim_record"),
            crunchPubkey.toBuffer(),
            cruncherPDA.toBuffer(),
          ],
          this.coordinatorProgram.programId
        );

        // Fetch the CheckpointClaimRecord to get the cruncher_index
        try {
          const claimRecord = await this.coordinatorProgram.account.checkpointClaimRecord.fetch(
            checkpointClaimRecordPDA
          );

          const cruncherIndex = (claimRecord as any).cruncherIndex as number;
          const [addressIndexMapItem] = PublicKey.findProgramAddressSync(
            [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), cruncherWallet.toBuffer()],
            this.coordinatorPoolProgram.programId
          );
          let mapIndex: number | null = null;
          const addressMapItemInfo = await this.provider.connection.getAccountInfo(
            addressIndexMapItem
          );
          if (addressMapItemInfo) {
            const mapAccount = await this.coordinatorPoolProgram.account.addressIndexMapItem.fetch(
              addressIndexMapItem
            );
            mapIndex = (mapAccount as any).index;
          }

          crunchers.push({
            claimRecordIndex: cruncherIndex,
            reward: Math.floor(reward),
            claimRecordPda: checkpointClaimRecordPDA,
            cruncherWallet,
            addressIndexMapItem,
            needsMapping: !addressMapItemInfo,
            mapIndex,
          });

          console.log(
            chalk.gray(
              `  Mapped ${walletAddress.slice(
                0,
                8
              )}... -> index ${cruncherIndex} (reward: ${Math.floor(reward)})`
            )
          );
        } catch (error) {
          throw new Error(
            `Cruncher wallet ${walletAddress} not registered for crunch ${emissionData.crunch}. ` +
              `Make sure the cruncher is registered for this crunch. ` +
              `Error: ${error instanceof Error ? error.message : String(error)}`
          );
        }
      }

      // Compute providers
      const computeProviders: any[] = [];
      for (const [address, reward] of Object.entries(computeProviderRewardsMap)) {
        computeProviders.push({
          provider: new PublicKey(address),
          reward: Math.floor(reward),
        });
      }

      // Data providers
      const dataProviders: any[] = [];
      for (const [address, reward] of Object.entries(dataProviderRewardsMap)) {
        dataProviders.push({
          provider: new PublicKey(address),
          reward: Math.floor(reward),
        });
      }

      // Get pool config and related accounts
      const poolConfigPDA = PublicKey.findProgramAddressSync(
        [Buffer.from(COORDINATOR_POOL_CONFIG)],
        this.coordinatorPoolProgram.programId
      )[0];

      let poolConfig;
      try {
        poolConfig = await this.coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(
          poolConfigPDA
        );
      } catch (error) {
        const customError = this.createEnhancedError(
          `Coordinator pool not initialized on ${
            this.resolvedOptions.network
          }. Account ${poolConfigPDA.toBase58()} is missing.`,
          "CoordinatorPoolNotInitializedError",
          "COORDINATOR_POOL_NOT_INITIALIZED",
          {
            poolConfig: poolConfigPDA.toBase58(),
            suggestion:
              "Run the admin CLI to initialize the coordinator pool (coordinator-pool initialize-coordinator-pool-data) or point the CLI to the cluster where it exists.",
          },
          error
        );
        this.handleError(customError);
      }

      if (!poolConfig) {
        return;
      }

      const ensureAccountExists = async (pubkey: PublicKey, label: string) => {
        const info = await this.provider.connection.getAccountInfo(pubkey);
        if (!info) {
          const customError = this.createEnhancedError(
            `${label} account ${pubkey.toBase58()} not found on ${this.resolvedOptions.network}.`,
            "CoordinatorPoolAccountMissingError",
            "COORDINATOR_POOL_ACCOUNT_MISSING",
            {
              account: pubkey.toBase58(),
              label,
              suggestion:
                "Re-run the pool initialization or recreate the missing account using the admin tooling.",
            }
          );
          this.handleError(customError);
        }
      };

      await ensureAccountExists(poolConfig.coordinatorPoolData, "Coordinator pool data");
      await ensureAccountExists(
        poolConfig.emissionCheckpointsBuffer,
        "Emission checkpoints buffer"
      );
      await ensureAccountExists(poolConfig.addressIndexMap, "Address index map");

      const coordinatorSigner = this.getSigner();
      const coordinatorPda = getCoordinatorAddress(coordinatorSigner);
      const mappingInstructions: TransactionInstruction[] = [];
      for (const entry of crunchers.filter((c) => c.needsMapping)) {
        console.log(
          chalk.cyan(
            `🧭 Mapping cruncher ${entry.cruncherWallet.toBase58()} to index ${entry.cruncherIndex}`
          )
        );
        const ix = await this.coordinatorPoolProgram.methods
          .mapAddressToNextIndex(entry.cruncherWallet)
          .accounts({
            payer: coordinatorSigner,
            crunch: crunchPubkey,
            payoutClaimRecord: entry.claimRecordPda,
            coordinator: coordinatorPda,
            poolConfig: poolConfigPDA,
            addressIndexMap: poolConfig.addressIndexMap,
            addressIndexMapItem: entry.addressIndexMapItem,
            systemProgram: SystemProgram.programId,
          })
          .instruction();
        mappingInstructions.push(ix);
      }
      if (mappingInstructions.length > 0) {
        await this.executeOrProposeInstructions(
          async () => mappingInstructions,
          `Map ${mappingInstructions.length} cruncher wallet${
            mappingInstructions.length === 1 ? "" : "s"
          }`,
          { useMultisigBatch: false }
        );

        for (const entry of crunchers.filter((c) => c.needsMapping)) {
          const mapAccount = await this.coordinatorPoolProgram.account.addressIndexMapItem.fetch(
            entry.addressIndexMapItem
          );
          entry.mapIndex = (mapAccount as any).index;
          entry.needsMapping = false;
        }
      }

      crunchers.forEach((entry) => {
        if (entry.mapIndex === null) {
          throw new Error(
            `Address index not found for cruncher ${entry.cruncherWallet.toBase58()}.`
          );
        }
      });

      const detailedMemo = `Add emission checkpoint for crunch ${emissionData.crunch.slice(
        0,
        8
      )}... with ${crunchers.length} crunchers, ${computeProviders.length} compute providers, ${
        dataProviders.length
      } data providers`;

      // Prepare parallel arrays for the instruction
      const cruncherIndices = crunchers.map((c) => c.mapIndex!);
      const cruncherRewards = crunchers.map((c) => new BN(c.reward));
      const remainingAccounts = crunchers.map((c) => ({
        pubkey: c.claimRecordPda,
        isSigner: false,
        isWritable: false,
      }));
      const computeProviderPubkeys = computeProviders.map((p) => p.provider);
      const computeProviderRewards = computeProviders.map((p) => new BN(p.reward));
      const dataProviderPubkeys = dataProviders.map((p) => p.provider);
      const dataProviderRewards = dataProviders.map((p) => new BN(p.reward));

      // Execute the instruction using parallel arrays
      const output = await this.executeOrProposeInstructions(
        async () => {
          const ix = await this.coordinatorPoolProgram.methods
            .addEmissionCheckpoint(
              cruncherIndices,
              cruncherRewards,
              computeProviderPubkeys,
              computeProviderRewards,
              dataProviderPubkeys,
              dataProviderRewards
            )
            .accounts({
              coordinator: coordinatorSigner,
              crunch: crunchPubkey,
              poolConfig: poolConfigPDA,
              coordinatorPoolData: poolConfig.coordinatorPoolData,
              emissionCheckpointsBuffer: poolConfig.emissionCheckpointsBuffer,
              addressIndexMap: poolConfig.addressIndexMap,
            })
            .remainingAccounts(remainingAccounts)
            .instruction();

          return [ix];
        },
        detailedMemo,
        { useMultisigBatch: false }
      );

      if (this.resolvedOptions.output === "json") {
        this.output({
          success: true,
          crunch: emissionData.crunch,
          cruncherCount: crunchers.length,
          computeProviderCount: computeProviders.length,
          dataProviderCount: dataProviders.length,
          output,
        });
      } else {
        this.displayActionComplete("Emission checkpoint added successfully", this.isMultisigMode());
      }
    } catch (error) {
      this.handleTransactionError(error, "add emission checkpoint");
    }
  }
}
