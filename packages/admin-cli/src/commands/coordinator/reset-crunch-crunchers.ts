import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

const CRUNCH_SEED = "crunch";

export class ResetCrunchCrunchersCommand extends BaseCommand {
  async execute(crunchIdentifier: string): Promise<void> {
    try {
      const program = this.program;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);
      const crunch = await program.account.crunch.fetch(crunchAddress);

      log.info(`Resetting crunchers list for ${crunch.name}`);

      const coordinatorConfig = this.getCoordinatorConfigAddress();
      const preCount = crunch.crunchers.length;

      await this.executeOrProposeInstructions(async () => {
        const instruction = await program.methods
          .resetCrunchCrunchers(crunch.name)
          .accounts({
            signer: this.getSigner(),
            coordinatorConfig,
            crunch: crunchAddress,
          })
          .instruction();

        return [instruction];
      }, `Reset crunchers list for ${crunch.name}`);

      const postCrunch = await program.account.crunch.fetch(crunchAddress);
      log.info(
        `Crunchers list cleared (went from ${preCount} entries to ${postCrunch.crunchers.length}).`
      );
    } catch (error) {
      this.handleError(error);
    }
  }

  private parseCrunchIdentifier(identifier: string): PublicKey {
    try {
      return new PublicKey(identifier);
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
    } catch (error) {
      const [crunchAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from(CRUNCH_SEED), Buffer.from(identifier)],
        this.program.programId
      );
      return crunchAddress;
    }
  }

  private getCoordinatorConfigAddress(): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("config")],
      this.program.programId
    );
    return address;
  }
}
