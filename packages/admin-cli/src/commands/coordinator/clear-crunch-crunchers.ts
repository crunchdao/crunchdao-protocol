import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class ClearCrunchCrunchersCommand extends BaseCommand {
  async execute(crunchIdentifier?: string): Promise<void> {
    try {
      const crunches = await this.program.account.crunch.all();

      const parsedKey = this.parsePublicKey(crunchIdentifier);
      const nameFilter = parsedKey ? null : crunchIdentifier?.trim();

      const crunchesToProcess = crunches.filter(({ publicKey, account }) => {
        if (!crunchIdentifier) {
          return true;
        }
        if (parsedKey) {
          return publicKey.equals(parsedKey);
        }
        return account.name === nameFilter;
      });

      if (crunchesToProcess.length === 0) {
        log.warn("No crunch accounts matched the provided filter. Nothing to clear.");
        return;
      }

      for (const { publicKey: crunchAddress, account: crunchAccount } of crunchesToProcess) {
        if (crunchAccount.crunchers.length === 0) {
          log.info(`Crunch ${crunchAccount.name} already has an empty crunchers list.`);
          continue;
        }

        this.displayAction(
          "Clearing crunch.crunchers",
          `${crunchAccount.name} (${crunchAddress.toBase58()})`
        );

        await this.executeOrProposeInstructions(async () => {
          const instruction = await this.program.methods
            .clearCrunchCrunchers(crunchAccount.name)
            .accounts({
              signer: this.provider.wallet.publicKey,
              crunch: crunchAddress,
            })
            .instruction();

          return [instruction];
        }, `Clear crunchers for ${crunchAccount.name}`);

        this.displayActionComplete("Cleared crunchers", this.isMultisigMode());
      }
    } catch (error) {
      this.handleError(error);
    }
  }

  private parsePublicKey(value?: string): PublicKey | null {
    if (!value) {
      return null;
    }
    try {
      return new PublicKey(value);
    } catch {
      return null;
    }
  }
}
