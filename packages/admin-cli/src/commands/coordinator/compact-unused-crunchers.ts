import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class CompactUnusedCrunchersCommand extends BaseCommand {
  async execute(crunchIdentifier: string): Promise<void> {
    try {
      const program = this.program;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);

      log.info(`Compacting unused crunchers for ${crunchIdentifier}`);

      const preCrunch = await program.account.crunch.fetch(crunchAddress);
      const preCount = preCrunch.crunchers.length;

      const coordinatorConfig = this.getCoordinatorConfigAddress();
      const crunchModelsAddress = this.getCrunchModelsAddress(crunchAddress);

      await this.executeOrProposeInstructions(async () => {
        const instruction = await program.methods
          .compactUnusedCrunchers(preCrunch.name)
          .accounts({
            signer: (program.provider.wallet as any).publicKey,
            coordinatorConfig,
            crunch: crunchAddress,
            crunchModels: crunchModelsAddress,
          })
          .instruction();

        return [instruction];
      }, `Compact unused crunchers for ${preCrunch.name}`);

      const postCrunch = await program.account.crunch.fetch(crunchAddress);
      const postCount = postCrunch.crunchers.length;

      log.info(
        `Cruncher count reduced from ${preCount} to ${postCount} (removed ${preCount - postCount}).`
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
        [Buffer.from("crunch"), Buffer.from(identifier)],
        this.program.programId
      );
      return crunchAddress;
    }
  }

  private getCrunchModelsAddress(crunch: PublicKey): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("crunch_models"), crunch.toBuffer()],
      this.program.programId
    );
    return address;
  }

  private getCoordinatorConfigAddress(): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("config")],
      this.program.programId
    );
    return address;
  }
}
