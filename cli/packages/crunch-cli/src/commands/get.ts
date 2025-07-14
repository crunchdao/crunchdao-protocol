import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { BaseCommand } from "../../../../shared/index";

export class GetCommand extends BaseCommand {
  async execute(name: string): Promise<void> {
    if (!name) {
      console.error("Error: Name parameter is required");
      process.exit(400);
    }

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    try {
      const crunchAddress = crunchAccountService.getCrunchAddress(name);
      const crunchAccount = await crunchAccountService.getCrunch(crunchAddress);
      
      const result = {
        address: crunchAddress.toBase58(),
        account: crunchAccount,
      };
      
      console.log(JSON.stringify(result, null, 2));
    } catch (error) {
      if (error instanceof Error && error.message.includes("Account does not exist")) {
        console.error("Error: Crunch not found");
        process.exit(404);
      }
      throw error;
    }
  }
}