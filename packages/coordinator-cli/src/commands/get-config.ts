import { getCoordinatorConfig, getCoordinatorConfigAddress } from "../../../../../lib/services/coordinator.service";
import { createTable, displayCoordinatorConfig, formatAddressWithLink } from "../../../../shared/utils";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/index";
import chalk from "chalk";

export class GetConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    await displayCoordinatorConfig(this.program, this.network);
  }
}