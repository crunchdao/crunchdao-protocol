import { displayCoordinatorConfig } from "@crunchdao/shared-cli";
import { BaseCommand } from "@crunchdao/shared-cli";

export class GetConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    await displayCoordinatorConfig(this.program, this.network);
  }
}
