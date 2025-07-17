import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { readPrizeJsonFile } from "../../../../shared/utils";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";

const MAX_PRIZES_BATCH_SIZE = 15;

export class CheckpointCommand extends BaseCommand {
  async initialize(
    crunchName: string,
    prizeFileName: string,
    dryrun: boolean = false
  ): Promise<void> {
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
      log.info("current checkpoint", Number(checkpoint?.index));
    }

    const prizes = readPrizeJsonFile(prizeFileName);
    const prizesToPayout = prizes.slice(0, MAX_PRIZES_BATCH_SIZE);

    if (!dryrun) {
      try {
        const tx = await crunchService.checkpointInitialize(crunchName, prizesToPayout);
        log.info("payout checkpoint initialized", tx);
      } catch (error) {
        log.error("Error initializing checkpoint:", error);
      }
    } else {
      log.info("payout checkpoint initialized (dryrun)");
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
    const checkpointAddress = crunchAccountService.getCheckpointAddress(
      crunchAddress,
      Number(checkpointIndex)
    );
    console.log(checkpointAddress.toBase58());
  }
}
