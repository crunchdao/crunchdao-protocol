import { BaseCommand } from "@crunchdao/shared-cli";
import { log } from "@crunchdao/sdk";
import { PublicKey } from "@solana/web3.js";

type RegistrationRow = {
  crunchAddress: string;
  index: number;
};

export class GetCruncherRegistrationsCommand extends BaseCommand {
  async execute(cruncherWallet: string): Promise<void> {
    try {
      const walletPublicKey = new PublicKey(cruncherWallet);

      const [cruncherAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from("cruncher"), walletPublicKey.toBuffer()],
        this.program.programId
      );

      let cruncherAccount;
      try {
        cruncherAccount = await this.program.account.cruncher.fetch(cruncherAddress);
      } catch (error: any) {
        const message = error?.message ?? "";
        if (message.includes("Account does not exist")) {
          log.warn(
            `Cruncher PDA ${cruncherAddress.toBase58()} does not exist for wallet ${walletPublicKey.toBase58()}`
          );
          return;
        }
        throw error;
      }

      const [registrationsAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from("cruncher_registrations"), cruncherAddress.toBuffer()],
        this.program.programId
      );

      let registrations;
      try {
        registrations = await this.program.account.cruncherRegistrations.fetch(
          registrationsAddress
        );
      } catch (error: any) {
        const message = error?.message ?? "";
        if (message.includes("Account does not exist")) {
          log.warn(
            `CruncherRegistrations account ${registrationsAddress.toBase58()} does not exist for cruncher ${cruncherAddress.toBase58()}`
          );
          return;
        }
        throw error;
      }

      const rows: RegistrationRow[] = registrations.registrations.map((registration) => ({
        crunchAddress: registration.crunch.toBase58(),
        index: registration.index,
      }));

      if (rows.length === 0) {
        log.info(
          `No crunch registrations found for cruncher ${cruncherAddress.toBase58()} (wallet ${walletPublicKey.toBase58()})`
        );
        return;
      }

      this.displayAction("Cruncher Registrations", cruncherAddress.toBase58());
      console.table(
        rows.map((row) => ({
          "Crunch Address": row.crunchAddress,
          "Cruncher Index": row.index,
        }))
      );
      this.displayActionComplete("Fetched cruncher registrations");
    } catch (error) {
      this.handleError(error);
    }
  }
}
