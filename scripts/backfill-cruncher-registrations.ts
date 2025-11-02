import { AnchorProvider, Program, setProvider } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import coordinatorIdl from "../packages/programs/src/coordinator.json";

type CoordinatorIdl = typeof coordinatorIdl;

async function main() {
  const provider = AnchorProvider.env();
  setProvider(provider);

  const programId = new PublicKey(
    (coordinatorIdl as any).address ?? (coordinatorIdl as any).metadata?.address
  );

  const program = new Program<CoordinatorIdl>(
    coordinatorIdl as CoordinatorIdl,
    programId,
    provider
  );

  const crunchAccounts = await program.account.crunch.all();
  console.log(`Found ${crunchAccounts.length} crunch accounts to process`);

  for (const { publicKey: crunchAddress, account: crunchAccount } of crunchAccounts) {
    const crunchName = crunchAccount.name;
    console.log(
      `Processing crunch ${crunchName} (${crunchAddress.toBase58()}) with ${
        crunchAccount.crunchers.length
      } registered crunchers`
    );

    for (let index = 0; index < crunchAccount.crunchers.length; index += 1) {
      const cruncherAddress = crunchAccount.crunchers[index];
      const [cruncherRegistrationsAddress] = PublicKey.findProgramAddressSync(
        [Buffer.from("cruncher_registrations"), cruncherAddress.toBuffer()],
        program.programId
      );

      let alreadyRegistered = false;
      try {
        const registrations = await program.account.cruncherRegistrations.fetch(
          cruncherRegistrationsAddress
        );
        alreadyRegistered = registrations.registrations.some((entry) =>
          entry.crunch.equals(crunchAddress)
        );
      } catch (error: any) {
        const message = error?.message ?? "";
        if (!message.includes("Account does not exist")) {
          throw error;
        }
      }

      if (alreadyRegistered) {
        continue;
      }

      console.log(
        `  Backfilling cruncher ${cruncherAddress.toBase58()} at index ${index} (registration PDA ${cruncherRegistrationsAddress.toBase58()})`
      );

      const signature = await program.methods
        .backfillCruncherRegistration(crunchName)
        .accounts({
          signer: provider.wallet.publicKey,
          crunch: crunchAddress,
          cruncher: cruncherAddress,
          cruncherRegistrations: cruncherRegistrationsAddress,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      console.log(`   ✔ transaction signature ${signature}`);
    }
  }

  console.log("Backfill complete");
}

main().catch((error) => {
  console.error("Backfill failed:", error);
  process.exit(1);
});
