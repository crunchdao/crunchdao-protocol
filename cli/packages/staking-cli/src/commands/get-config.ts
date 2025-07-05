import { getStakingConfig } from "../../../../../lib/services/staking.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../lib/base-command";

export class GetConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      const config = await getStakingConfig(this.program);
      log.info("Staking config details:", config);
    } catch (error) {
      log.error("The Config is not set. Create the config first.");
    }
  }
}