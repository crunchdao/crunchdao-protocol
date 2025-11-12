import { BaseCommand } from "@crunchdao/shared-cli";
import { displayCoordinatorConfig } from "@crunchdao/shared-cli";

export class ShowConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    await displayCoordinatorConfig(this.coordinatorProgram, this.network);
  }
}
