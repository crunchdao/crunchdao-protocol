import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
const CRUNCH_SEED = "crunch";
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

export class InitCrunchRegistrationStateCommand extends BaseCommand {
  async execute(crunchIdentifier: string): Promise<void> {
    try {
      const program = this.coordinatorProgram;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);

      const crunch = await program.account.crunch.fetch(crunchAddress);

      log.info(`Initializing CrunchRegistrationState for ${crunch.name}`);

      const coordinatorConfig = this.getCoordinatorConfigAddress();
      const crunchRegistrationStateAddress = this.getCrunchRegistrationStateAddress(crunchAddress);

      // We rely on the persisted cruncher list to determine the next available index.
      const nextIndex = Array.isArray(crunch.crunchers) ? crunch.crunchers.length : 0;

      await this.executeOrProposeInstructions(async () => {
        const instruction = await program.methods
          .initCrunchRegistrationState(crunch.name, nextIndex)
          .accounts({
            signer: this.getSigner(),
            coordinatorConfig,
            crunch: crunchAddress,
            crunchRegistrationState: crunchRegistrationStateAddress,
          })
          .instruction();

        return [instruction];
      }, `Initialize CrunchRegistrationState for ${crunch.name} (next_index=${nextIndex})`);

      const registrationState = await program.account.crunchRegistrationState.fetch(
        crunchRegistrationStateAddress
      );

      log.info(
        `CrunchRegistrationState initialized with next_index=${registrationState.nextIndex}.`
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
        this.coordinatorProgram.programId
      );
      return crunchAddress;
    }
  }

  private getCrunchRegistrationStateAddress(crunch: PublicKey): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from(CRUNCH_REGISTRATION_STATE_SEED), crunch.toBuffer()],
      this.coordinatorProgram.programId
    );
    return address;
  }

  private getCoordinatorConfigAddress(): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from("config")],
      this.coordinatorProgram.programId
    );
    return address;
  }
}
