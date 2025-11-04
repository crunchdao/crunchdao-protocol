import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

export class PurgeUnusedCrunchersCommand extends BaseCommand {
  async execute(crunchIdentifier: string): Promise<void> {
    try {
      const program = this.program;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);

      log.info(`Purging unused crunchers for ${crunchIdentifier}`);

      const preCrunch = await program.account.crunch.fetch(crunchAddress);
      const registrationStateAddress = this.getCrunchRegistrationStateAddress(crunchAddress);
      const preRegistrationState = await program.account.crunchRegistrationState.fetch(
        registrationStateAddress
      );
      const preNextIndex = preRegistrationState.nextIndex;

      const coordinatorConfig = this.getCoordinatorConfigAddress();
      const crunchModelsAddress = this.getCrunchModelsAddress(crunchAddress);

      await this.executeOrProposeInstructions(async () => {
        const instruction = await program.methods
          .purgeUnusedCrunchers(preCrunch.name)
          .accounts({
            signer: (program.provider.wallet as any).publicKey,
            coordinatorConfig,
            crunch: crunchAddress,
            crunchModels: crunchModelsAddress,
            crunchRegistrationState: registrationStateAddress,
          })
          .instruction();

        return [instruction];
      }, `Purge unused crunchers for ${preCrunch.name}`);

      const postRegistrationState = await program.account.crunchRegistrationState.fetch(
        registrationStateAddress
      );

      log.info(
        `Next available cruncher index updated from ${preNextIndex} to ${postRegistrationState.nextIndex}.`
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

  private getCrunchRegistrationStateAddress(crunch: PublicKey): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("crunch_registration_state_2"), crunch.toBuffer()],
      this.program.programId
    );
    return address;
  }
}
