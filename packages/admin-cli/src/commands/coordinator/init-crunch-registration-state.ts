import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";
import bs58 from "bs58";

const CRUNCH_SEED = "crunch";
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

export class InitCrunchRegistrationStateCommand extends BaseCommand {
  async execute(crunchIdentifier: string): Promise<void> {
    try {
      const program = this.program;
      const crunchAddress = this.parseCrunchIdentifier(crunchIdentifier);

      const crunch = await program.account.crunch.fetch(crunchAddress);

      log.info(`Initializing CrunchRegistrationState for ${crunch.name}`);

      const coordinatorConfig = this.getCoordinatorConfigAddress();
      const crunchRegistrationStateAddress = this.getCrunchRegistrationStateAddress(crunchAddress);

      // Determine the next index from existing claim records (highest index + 1)
      let nextIndex = 0;
      try {
        const claimRecords = await program.account.checkpointClaimRecord.all([
          {
            memcmp: {
              offset: 8 + 2, // discriminator + cruncher_index (u16)
              bytes: bs58.encode(crunchAddress.toBuffer()),
            },
          },
        ]);

        if (claimRecords.length > 0) {
          nextIndex =
            Math.max(...claimRecords.map((record) => record.account.cruncherIndex)) + 1;
        }
      } catch (error) {
        log.warn("Unable to fetch existing checkpoint claim records, defaulting next_index to 0", {
          error,
        });
      }

      await this.executeOrProposeInstructions(async () => {
        const instruction = await program.methods
          .initCrunchRegistrationState(crunch.name, nextIndex)
          .accounts({
            signer: (program.provider.wallet as any).publicKey,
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
        this.program.programId
      );
      return crunchAddress;
    }
  }

  private getCrunchRegistrationStateAddress(crunch: PublicKey): PublicKey {
    const [address] = PublicKey.findProgramAddressSync(
      [Buffer.from(CRUNCH_REGISTRATION_STATE_SEED), crunch.toBuffer()],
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
