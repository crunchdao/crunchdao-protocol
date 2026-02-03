import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import {
  EnhancedBaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";
import {
  initializeCrunchModelPoolInstruction,
  addModelInstruction,
  updateStakingThresholdInstruction,
  updateCFacInstruction,
  updateMmFacInstruction,
  crunchModelAdvanceInstruction,
  getCrunchModelPool,
  getCrunchModelShard,
  getCrunchModelPoolAddress,
  getCrunchModelShardAddress,
  CruncherModelAdvanceRequest,
} from "@crunchdao/sdk";
import { CrunchAccountServiceWithContext } from "@crunchdao/sdk";
import * as fs from "fs";

export class InitializeModelPoolCommand extends EnhancedBaseCommand {
  async execute(
    crunchName: string,
    stakingThreshold: string,
    cFac: string,
    mmFac: string
  ): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await initializeCrunchModelPoolInstruction(
            this.coordinatorPoolProgram,
            crunchAddress,
            BigInt(stakingThreshold),
            BigInt(cFac),
            BigInt(mmFac),
            this.getSigner()
          ),
        ];
      }, `Initialize model pool for crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Model pool initialized for "${crunchName}"`, false);

        const poolAddress = getCrunchModelPoolAddress(crunchAddress);
        const table = createTableWithoutBorders();
        table.push(
          [chalk.gray("Crunch:"), formatAddressWithLink(crunchAddress.toBase58(), this.network)],
          [chalk.gray("Model Pool:"), formatAddressWithLink(poolAddress.toBase58(), this.network)],
          [chalk.gray("Staking Threshold:"), chalk.white(stakingThreshold)],
          [chalk.gray("C Factor:"), chalk.white(cFac)],
          [chalk.gray("MM Factor:"), chalk.white(mmFac)]
        );
        console.log(table.toString());
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class AddModelCommand extends EnhancedBaseCommand {
  async execute(crunchName: string, modelId: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    // Get crunch models to find the model by ID
    const crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
    const crunchModelsAddress = crunchModels.address;

    // Fetch all models to find the one with matching ID
    let foundModel: { address: PublicKey; cruncherIndex: number } | null = null;
    for (const activeModel of crunchModels.account.models) {
      try {
        const modelAccount = await crunchAccountService.getModelByAddress(activeModel.modelKey);
        if (modelAccount && modelAccount.id === modelId) {
          foundModel = {
            address: activeModel.modelKey,
            cruncherIndex: activeModel.cruncherIndex,
          };
          break;
        }
      } catch {
        // Skip models that can't be fetched
      }
    }

    if (!foundModel) {
      console.error(chalk.red(`Model with ID "${modelId}" not found in crunch "${crunchName}"`));
      process.exit(1);
    }

    // Get the cruncher to find the owner wallet
    // The cruncher PDA is stored in the model.owner field
    const modelAccount = await crunchAccountService.getModelByAddress(foundModel.address);
    let ownerWallet: PublicKey | null = null;

    if (modelAccount) {
      // model.owner is the cruncher PDA, fetch the cruncher to get the wallet
      const cruncherAccount = await this.coordinatorProgram.account.cruncher.fetch(
        modelAccount.owner
      );
      ownerWallet = cruncherAccount.owner;
    }

    if (!ownerWallet) {
      console.error(chalk.red(`Could not find owner wallet for model "${modelId}"`));
      process.exit(1);
    }

    // Get current pool to determine shard index
    const pool = await getCrunchModelPool(this.coordinatorPoolProgram, crunchAddress);
    const shardIndexNum = Math.floor(Number(pool.numModels) / 100);

    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await addModelInstruction(
            this.coordinatorPoolProgram,
            crunchAddress,
            crunchModelsAddress,
            foundModel!.address,
            ownerWallet!,
            shardIndexNum,
            this.getSigner()
          ),
        ];
      }, `Add model "${modelId}" to crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Model added to "${crunchName}"`, false);

        const table = createTableWithoutBorders();
        table.push(
          [chalk.gray("Model ID:"), chalk.white(modelId)],
          [
            chalk.gray("Model Address:"),
            formatAddressWithLink(foundModel.address.toBase58(), this.network),
          ],
          [
            chalk.gray("Owner Wallet:"),
            formatAddressWithLink(ownerWallet.toBase58(), this.network),
          ],
          [chalk.gray("Shard Index:"), chalk.white(shardIndexNum.toString())]
        );
        console.log(table.toString());
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class UpdateModelPoolCommand extends EnhancedBaseCommand {
  async executeStakingThreshold(crunchName: string, stakingThreshold: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateStakingThresholdInstruction(
            this.coordinatorPoolProgram,
            crunchAddress,
            BigInt(stakingThreshold),
            this.getSigner()
          ),
        ];
      }, `Update staking threshold to ${stakingThreshold} for crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`Staking threshold updated for "${crunchName}"`, false);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }

  async executeCFac(crunchName: string, cFac: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateCFacInstruction(
            this.coordinatorPoolProgram,
            crunchAddress,
            BigInt(cFac),
            this.getSigner()
          ),
        ];
      }, `Update c_fac to ${cFac} for crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`C factor updated for "${crunchName}"`, false);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }

  async executeMmFac(crunchName: string, mmFac: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateMmFacInstruction(
            this.coordinatorPoolProgram,
            crunchAddress,
            BigInt(mmFac),
            this.getSigner()
          ),
        ];
      }, `Update mm_fac to ${mmFac} for crunch "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(`MM factor updated for "${crunchName}"`, false);
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class ModelAdvanceCommand extends EnhancedBaseCommand {
  async execute(crunchName: string, performanceFile: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    // Read and parse the performance file
    const fileContent = fs.readFileSync(performanceFile, "utf-8");
    const performanceData = JSON.parse(fileContent) as Array<{
      modelId: string;
      corr: string;
      mmc: string;
    }>;

    // Get crunch models to resolve model IDs to addresses
    const crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);

    // Build a map of modelId -> { address, cruncherIndex }
    const modelIdToInfo: Map<string, { address: PublicKey; cruncherIndex: number }> = new Map();
    for (const activeModel of crunchModels.account.models) {
      try {
        const modelAccount = await crunchAccountService.getModelByAddress(activeModel.modelKey);
        if (modelAccount) {
          modelIdToInfo.set(modelAccount.id, {
            address: activeModel.modelKey,
            cruncherIndex: activeModel.cruncherIndex,
          });
        }
      } catch {
        // Skip models that can't be fetched
      }
    }

    // Get pool to determine shard indices
    const pool = await getCrunchModelPool(this.coordinatorPoolProgram, crunchAddress);
    const poolAddress = getCrunchModelPoolAddress(crunchAddress);

    // Get all shards to build model -> shardIndex mapping
    const maxShardIndex = pool.numModels > 0 ? Math.floor((Number(pool.numModels) - 1) / 100) : 0;
    const shardAddresses: PublicKey[] = [];
    const modelToShardIndex: Map<string, number> = new Map();

    for (let i = 0; i <= maxShardIndex; i++) {
      shardAddresses.push(getCrunchModelShardAddress(poolAddress, i));
      try {
        const shard = await getCrunchModelShard(this.coordinatorPoolProgram, crunchAddress, i);
        for (const model of shard.models) {
          modelToShardIndex.set(model.model.toBase58(), i);
        }
      } catch {
        // Shard may not exist yet
      }
    }

    // Convert to CruncherModelAdvanceRequest format, resolving model IDs
    const modelInputs: CruncherModelAdvanceRequest[] = [];
    const notFoundIds: string[] = [];

    for (const item of performanceData) {
      const modelInfo = modelIdToInfo.get(item.modelId);
      if (!modelInfo) {
        notFoundIds.push(item.modelId);
        continue;
      }

      const shardIndex = modelToShardIndex.get(modelInfo.address.toBase58());
      if (shardIndex === undefined) {
        console.log(
          chalk.yellow(`Warning: Model "${item.modelId}" not found in any shard, skipping`)
        );
        continue;
      }

      modelInputs.push({
        model: modelInfo.address,
        modelShardIndex: shardIndex,
        corr: BigInt(item.corr),
        mmc: BigInt(item.mmc),
      });
    }

    if (notFoundIds.length > 0) {
      console.log(
        chalk.yellow(`Warning: The following model IDs were not found: ${notFoundIds.join(", ")}`)
      );
    }

    if (modelInputs.length === 0) {
      console.log(chalk.red("No valid models to advance"));
      process.exit(1);
    }

    try {
      await this.executeOrProposeInstructions(async () => {
        return [
          await crunchModelAdvanceInstruction(
            this.coordinatorPoolProgram,
            crunchAddress,
            modelInputs,
            shardAddresses,
            this.getSigner()
          ),
        ];
      }, `Advance model pool for crunch "${crunchName}" with ${modelInputs.length} models`);

      if (!this.isMultisigMode()) {
        this.displayActionComplete(
          `Model pool advanced for "${crunchName}" (${modelInputs.length} models)`,
          false
        );
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}

export class GetModelPoolCommand extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const poolAddress = getCrunchModelPoolAddress(crunchAddress);

    try {
      const pool = await getCrunchModelPool(this.coordinatorPoolProgram, crunchAddress);

      const table = createTableWithoutBorders();
      table.push(
        [chalk.gray("Crunch:"), formatAddressWithLink(crunchAddress.toBase58(), this.network)],
        [chalk.gray("Model Pool:"), formatAddressWithLink(poolAddress.toBase58(), this.network)],
        [chalk.gray("Last Updated Epoch:"), chalk.white(pool.lastUpdatedEpoch.toString())],
        [chalk.gray("Number of Models:"), chalk.white(pool.numModels.toString())],
        [chalk.gray("Total Stake:"), chalk.white(pool.totalStake.toString())],
        [chalk.gray("Delta Stake:"), chalk.white(pool.deltaStake.toString())],
        [chalk.gray("Staking Threshold:"), chalk.white(pool.stakingThreshold.toString())],
        [chalk.gray("C Factor:"), chalk.white(pool.cFac.toString())],
        [chalk.gray("MM Factor:"), chalk.white(pool.mmFac.toString())]
      );
      console.log(table.toString());
    } catch (error: any) {
      if (error.message?.includes("Account does not exist")) {
        console.log(chalk.yellow(`No model pool found for crunch "${crunchName}"`));
      } else {
        throw error;
      }
    }
  }
}

export class GetModelShardCommand extends EnhancedBaseCommand {
  async execute(crunchName: string, shardIndex: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const shardIndexNum = parseInt(shardIndex);

    try {
      const shard = await getCrunchModelShard(
        this.coordinatorPoolProgram,
        crunchAddress,
        shardIndexNum
      );

      const poolAddress = getCrunchModelPoolAddress(crunchAddress);
      const shardAddress = getCrunchModelShardAddress(poolAddress, shardIndexNum);

      console.log(chalk.bold(`\nShard ${shardIndex} for crunch "${crunchName}":`));
      console.log(
        chalk.gray(`Address: ${formatAddressWithLink(shardAddress.toBase58(), this.network)}`)
      );
      console.log(
        chalk.gray(`Pool: ${formatAddressWithLink(shard.pool.toBase58(), this.network)}`)
      );
      console.log(chalk.gray(`Models: ${shard.models.length}`));
      console.log();

      if (shard.models.length > 0) {
        console.log(chalk.bold("Models:"));
        for (const model of shard.models) {
          const table = createTableWithoutBorders();
          table.push(
            [chalk.gray("  Model:"), formatAddressWithLink(model.model.toBase58(), this.network)],
            [chalk.gray("  Cruncher Index:"), chalk.white(model.cruncherIndex.toString())],
            [chalk.gray("  Total Stake:"), chalk.white(model.totalStake.toString())],
            [chalk.gray("  Delta Stake:"), chalk.white(model.deltaStake.toString())]
          );
          console.log(table.toString());
          console.log();
        }
      }
    } catch (error: any) {
      if (error.message?.includes("Account does not exist")) {
        console.log(chalk.yellow(`No shard ${shardIndex} found for crunch "${crunchName}"`));
      } else {
        throw error;
      }
    }
  }
}

export class ListPoolModelsCommand extends EnhancedBaseCommand {
  async execute(crunchName: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    try {
      // Get pool info
      const pool = await getCrunchModelPool(this.coordinatorPoolProgram, crunchAddress);

      if (pool.numModels === 0) {
        console.log(chalk.yellow(`No models in pool for crunch "${crunchName}"`));
        return;
      }

      // Build model address -> model ID mapping from CrunchModels
      const crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);
      const modelAddressToId: Map<string, string> = new Map();

      for (const activeModel of crunchModels.account.models) {
        try {
          const modelAccount = await crunchAccountService.getModelByAddress(activeModel.modelKey);
          if (modelAccount) {
            modelAddressToId.set(activeModel.modelKey.toBase58(), modelAccount.id);
          }
        } catch {
          // Skip models that can't be fetched
        }
      }

      // Get all shards and list models
      const maxShardIndex = Math.floor((Number(pool.numModels) - 1) / 100);

      console.log(chalk.bold(`\nModels in pool for crunch "${crunchName}":`));
      console.log(chalk.gray(`Total models: ${pool.numModels}`));
      console.log();

      const allModels: Array<{
        modelId: string;
        address: string;
        shardIndex: number;
        totalStake: string;
        deltaStake: string;
      }> = [];

      for (let shardIndex = 0; shardIndex <= maxShardIndex; shardIndex++) {
        try {
          const shard = await getCrunchModelShard(
            this.coordinatorPoolProgram,
            crunchAddress,
            shardIndex
          );

          for (const model of shard.models) {
            const modelId = modelAddressToId.get(model.model.toBase58()) || "unknown";
            allModels.push({
              modelId,
              address: model.model.toBase58(),
              shardIndex,
              totalStake: model.totalStake.toString(),
              deltaStake: model.deltaStake.toString(),
            });
          }
        } catch {
          // Shard may not exist
        }
      }

      // Display as table
      for (const model of allModels) {
        const table = createTableWithoutBorders();
        table.push(
          [chalk.gray("Model ID:"), chalk.white(model.modelId)],
          [chalk.gray("Address:"), formatAddressWithLink(model.address, this.network)],
          [chalk.gray("Shard:"), chalk.white(model.shardIndex.toString())],
          [chalk.gray("Total Stake:"), chalk.white(model.totalStake)],
          [chalk.gray("Delta Stake:"), chalk.white(model.deltaStake)]
        );
        console.log(table.toString());
        console.log();
      }

      // Also output JSON format hint for advance command
      console.log(chalk.bold("Example performance file for advance command:"));
      const exampleJson = allModels.slice(0, 3).map((m) => ({
        modelId: m.modelId,
        corr: "500000000",
        mmc: "300000000",
      }));
      console.log(chalk.cyan(JSON.stringify(exampleJson, null, 2)));
    } catch (error: any) {
      if (error.message?.includes("Account does not exist")) {
        console.log(chalk.yellow(`No model pool found for crunch "${crunchName}"`));
      } else {
        throw error;
      }
    }
  }
}
