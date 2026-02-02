import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { Program } from "@coral-xyz/anchor";
import { BaseCommand, createTableWithoutBorders } from "@crunchdao/shared-cli";
import {
  stakeOnModelInstruction,
  unstakeOnModelInstruction,
  claimModelRewardsInstruction,
  getCrunchModelPool,
  getModelRewardsClaimRecord,
  getCrunchModelPoolAddress,
  formatCrunch,
  parseCrunch,
} from "@crunchdao/sdk";
import { CoordinatorPool, CoordinatorPoolIDL, Staking, StakingIDL } from "@crunchdao/programs";

export class StakeOnModelCommand extends BaseCommand {
  async execute(
    crunchAddress: string,
    modelAddress: string,
    shardIndex: number,
    amount: number
  ): Promise<void> {
    const crunchPubkey = new PublicKey(crunchAddress);
    const modelPubkey = new PublicKey(modelAddress);

    const coordinatorPoolProgram = new Program(
      CoordinatorPoolIDL as CoordinatorPool,
      this.provider
    );
    const stakingProgram = new Program(StakingIDL as Staking, this.provider);

    const amountBigInt = parseCrunch(amount);
    const formattedAmount = formatCrunch(amountBigInt);

    this.displayAction(`Staking ${formattedAmount} CRNCH on model ${modelAddress.slice(0, 8)}...`);

    try {
      const instruction = await stakeOnModelInstruction(
        coordinatorPoolProgram,
        stakingProgram,
        crunchPubkey,
        modelPubkey,
        shardIndex,
        amountBigInt,
        this.provider.wallet.publicKey
      );

      const signature = await this.provider.sendAndConfirm(
        new (await import("@solana/web3.js")).Transaction().add(instruction)
      );

      this.displayActionComplete(`Staked ${formattedAmount} CRNCH on model`);
      console.log(chalk.gray(`Transaction: ${signature}`));

      const table = createTableWithoutBorders();
      table.push(
        [chalk.gray("Crunch:"), crunchAddress],
        [chalk.gray("Model:"), modelAddress],
        [chalk.gray("Shard Index:"), chalk.white(shardIndex.toString())],
        [chalk.gray("Amount:"), chalk.green(`${formattedAmount} CRNCH`)]
      );
      console.log(table.toString());
    } catch (error) {
      console.error(chalk.red("❌ Error staking on model:"), error);
      throw error;
    }
  }
}

export class UnstakeOnModelCommand extends BaseCommand {
  async execute(
    crunchAddress: string,
    modelAddress: string,
    shardIndex: number,
    positionIndex: number,
    amount: number
  ): Promise<void> {
    const crunchPubkey = new PublicKey(crunchAddress);
    const modelPubkey = new PublicKey(modelAddress);

    const coordinatorPoolProgram = new Program(
      CoordinatorPoolIDL as CoordinatorPool,
      this.provider
    );
    const stakingProgram = new Program(StakingIDL as Staking, this.provider);

    const amountBigInt = parseCrunch(amount);
    const formattedAmount = formatCrunch(amountBigInt);

    this.displayAction(
      `Unstaking ${formattedAmount} CRNCH from model ${modelAddress.slice(0, 8)}...`
    );

    try {
      const instruction = await unstakeOnModelInstruction(
        coordinatorPoolProgram,
        stakingProgram,
        crunchPubkey,
        modelPubkey,
        shardIndex,
        positionIndex,
        amountBigInt,
        this.provider.wallet.publicKey
      );

      const signature = await this.provider.sendAndConfirm(
        new (await import("@solana/web3.js")).Transaction().add(instruction)
      );

      this.displayActionComplete(`Unstaked ${formattedAmount} CRNCH from model`);
      console.log(chalk.gray(`Transaction: ${signature}`));

      const table = createTableWithoutBorders();
      table.push(
        [chalk.gray("Crunch:"), crunchAddress],
        [chalk.gray("Model:"), modelAddress],
        [chalk.gray("Shard Index:"), chalk.white(shardIndex.toString())],
        [chalk.gray("Position Index:"), chalk.white(positionIndex.toString())],
        [chalk.gray("Amount:"), chalk.yellow(`${formattedAmount} CRNCH`)]
      );
      console.log(table.toString());
    } catch (error) {
      console.error(chalk.red("❌ Error unstaking from model:"), error);
      throw error;
    }
  }
}

export class ClaimModelRewardsCommand extends BaseCommand {
  async execute(crunchAddress: string): Promise<void> {
    const crunchPubkey = new PublicKey(crunchAddress);

    const coordinatorPoolProgram = new Program(
      CoordinatorPoolIDL as CoordinatorPool,
      this.provider
    );
    const stakingProgram = new Program(StakingIDL as Staking, this.provider);

    this.displayAction(`Claiming model rewards for crunch ${crunchAddress.slice(0, 8)}...`);

    try {
      const instruction = await claimModelRewardsInstruction(
        coordinatorPoolProgram,
        stakingProgram,
        crunchPubkey,
        this.provider.wallet.publicKey
      );

      const signature = await this.provider.sendAndConfirm(
        new (await import("@solana/web3.js")).Transaction().add(instruction)
      );

      this.displayActionComplete(`Model rewards claimed`);
      console.log(chalk.gray(`Transaction: ${signature}`));
    } catch (error: any) {
      if (error.message?.includes("Account does not exist")) {
        console.log(chalk.yellow("No pending rewards to claim or claim record not found."));
      } else {
        console.error(chalk.red("❌ Error claiming model rewards:"), error);
        throw error;
      }
    }
  }
}

export class GetModelStakeCommand extends BaseCommand {
  async execute(crunchAddress: string): Promise<void> {
    const crunchPubkey = new PublicKey(crunchAddress);

    const coordinatorPoolProgram = new Program(
      CoordinatorPoolIDL as CoordinatorPool,
      this.provider
    );

    try {
      const pool = await getCrunchModelPool(coordinatorPoolProgram, crunchPubkey);
      const poolAddress = getCrunchModelPoolAddress(crunchPubkey);

      console.log(chalk.bold("\nModel Pool Info:"));
      const table = createTableWithoutBorders();
      table.push(
        [chalk.gray("Pool Address:"), poolAddress.toBase58()],
        [chalk.gray("Crunch:"), pool.crunch.toBase58()],
        [
          chalk.gray("Total Stake:"),
          chalk.green(formatCrunch(BigInt(pool.totalStake.toString())) + " CRNCH"),
        ],
        [chalk.gray("Total Models:"), chalk.white(pool.numModels.toString())],
        [chalk.gray("Last Epoch:"), chalk.white(pool.lastUpdatedEpoch.toString())]
      );
      console.log(table.toString());

      // Try to get claim record for current wallet
      try {
        const claimRecord = await getModelRewardsClaimRecord(
          coordinatorPoolProgram,
          crunchPubkey,
          this.provider.wallet.publicKey
        );

        console.log(chalk.bold("\nYour Claim Record:"));
        const claimTable = createTableWithoutBorders();
        claimTable.push(
          [chalk.gray("Last Claimed Epoch:"), chalk.white(claimRecord.lastEpoch.toString())],
          [chalk.gray("Wallet:"), claimRecord.cruncherWallet.toBase58()]
        );
        console.log(claimTable.toString());
      } catch (error: any) {
        if (error.message?.includes("Account does not exist")) {
          console.log(
            chalk.gray("\nNo claim record found for your wallet (not staked on any models).")
          );
        }
      }
    } catch (error: any) {
      if (error.message?.includes("Account does not exist")) {
        console.log(chalk.yellow("No model pool found for this crunch."));
      } else {
        console.error(chalk.red("❌ Error getting model stake info:"), error);
        throw error;
      }
    }
  }
}
