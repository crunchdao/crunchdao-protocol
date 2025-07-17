import { CrunchServiceWithContext } from "../../../../../lib/services/crunch.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { BaseCommand } from "../../../../shared/index";

export class GetCrunchCommand extends BaseCommand {

  private getCrunchService() {
    return CrunchServiceWithContext({
      program: this.program,
    });
  }

  async execute(name: string): Promise<void> {
    if (!name) {
      console.error("Error: Name parameter is required");
      process.exit(400);
    }

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    try {
      const crunchService = this.getCrunchService();
      const crunch = await crunchService.getCrunch(name);
      console.log(JSON.stringify(crunch, null, 2));
    } catch (error) {
      if (error instanceof Error && error.message.includes("Account does not exist")) {
        console.error("Error: Crunch not found");
        process.exit(404);
      }
      throw error;
    }
  }
}