import { BaseCommand } from "../../../../shared/commands/base-command";
import { displayCoordinatorConfig } from "../../../../shared/utils";

export class ShowConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    await displayCoordinatorConfig(this.program, this.network);
  }
}