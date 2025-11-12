import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class PurgeUnusedCrunchersCommand extends BaseCommand {
  async execute(crunchIdentifier: string): Promise<void> {
    try {
      const program = this.coordinatorprogram;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);

      log.info(`Purging unused crunchers for ${crunchIdentifier}`);

      const preCrunch = await program.account.crunch.fetch(crunchAddress);
      const preCount = preCrunch.crunchers.length;

      await this.executeOrProposeInstructions(async () => {
        const instruction = await program.methods
          .purgeUnusedCrunchers(preCrunch.name)
          .accounts({
            signer: this.getSigner(),
          })
          .instruction();

        return [instruction];
      }, `Purge unused crunchers for ${preCrunch.name}`);

      const postCrunch = await program.account.crunch.fetch(crunchAddress);
      const postCount = postCrunch.crunchers.length;

      log.info(
        `Cruncher count reduced from ${preCount} to ${postCount} (purged ${preCount - postCount}).`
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
      // Assume name and derive PDA
      const [crunchAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from("crunch"), Buffer.from(identifier)],
        this.coordinatorprogram.programId
      );
      return crunchAddress;
    }
  }

  private getCrunchModelsAddress(crunch: PublicKey): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("crunch_models"), crunch.toBuffer()],
      this.coordinatorprogram.programId
    );
    return address;
  }

  private getCoordinatorConfigAddress(): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("config")],
      this.coordinatorprogram.programId
    );
    return address;
  }
}
