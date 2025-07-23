import * as fs from "fs";
import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { readPrizeJsonFile } from "../../../../shared/utils";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";

const MAX_PRIZES_BATCH_SIZE = 15;

class CheckpointError extends Error {
    constructor(message: string) {
        super(message); // Call the constructor of the base class `Error`
        this.name = "CheckpointError"; 
        Object.setPrototypeOf(this, CheckpointError.prototype);
    }
}

export class CheckpointCommand extends BaseCommand {
  async create(crunchName: string, prizeFileName: string, dryrun: boolean = false): Promise<void> {
    const crunchService = CrunchServiceWithContext({
      program: this.program,
    });

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const crunch = await crunchAccountService.getCrunch(crunchAddress);
    
    if (crunch.lastCheckpointIndex > 0) {
      const currentCheckpointAccountAndAddress =
        await crunchAccountService.getCurrentCheckpoint(crunchAddress);
      const checkpoint = currentCheckpointAccountAndAddress?.account;
      log.debug("current checkpoint", Number(checkpoint?.index));
    }

    //check if prize file exists
    if (!prizeFileName) {
      throw new CheckpointError("Prize file name is required");
    }
    if (!fs.existsSync(prizeFileName)) {
      throw new CheckpointError(`Prize file "${prizeFileName}" does not exist`);
    }
    const prizes = readPrizeJsonFile(prizeFileName);
    const prizesToPayout = prizes.slice(0, MAX_PRIZES_BATCH_SIZE);

    if (!dryrun) {
      try {
        const output = await crunchService.checkpointInitialize(crunchName, prizesToPayout);
        console.log(JSON.stringify(output, null, 2));
      } catch (error) {
        log.debug("Error creating checkpoint:", error);
        throw new CheckpointError(`Failed to create checkpoint for crunch "${crunchName}": ${error.message}`);
      }
    } else {
      log.debug("payout checkpoint created (dryrun)");
    }
  }

  async getCurrent(crunchName: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const checkpoint = await crunchAccountService.getCurrentCheckpoint(crunchAddress);
    console.log(JSON.stringify(checkpoint, null, 2));
  }

  async getAddress(crunchName: string, checkpointIndex: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
    const checkpointAddress = crunchAccountService.getCheckpointAddress(crunchAddress, Number(checkpointIndex));
    console.log(checkpointAddress.toBase58());
  }
}