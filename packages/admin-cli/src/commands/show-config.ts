import { BaseCommand } from "@crunchdao/shared-cli/commands/base-command";
import { displayCoordinatorConfig } from "@crunchdao/shared-cli/utils";

export class ShowConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    await displayCoordinatorConfig(this.program, this.network);
  }
}
