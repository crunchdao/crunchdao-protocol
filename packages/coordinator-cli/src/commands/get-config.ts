import { displayCoordinatorConfig } from "@crunchdao/shared-cli/utils";
import { BaseCommand } from "@crunchdao/shared-cli/index";

export class GetConfigCommand extends BaseCommand {
  async execute(): Promise<void> {
    await displayCoordinatorConfig(this.program, this.network);
  }
}
