import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { BaseCommand } from "../../../../shared/index";

export class AddressCommand extends BaseCommand {
  async execute(name: string): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.program,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(name);
    console.log(crunchAddress.toBase58());
  }
}
