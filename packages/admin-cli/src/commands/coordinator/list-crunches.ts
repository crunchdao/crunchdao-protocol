import { BaseCommand, createTable, formatAddressWithLink } from "@crunchdao/shared-cli";
import { PublicKey } from "@solana/web3.js";
import chalk from "chalk";

// Seed from the coordinator program
const CRUNCH_REGISTRATION_STATE_SEED = "crunch_registration_state_2";

export class ListCrunchesCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      this.displayAction("Fetching all Crunch accounts");

      // Fetch all crunch accounts
      const crunchAccounts = await this.coordinatorProgram.account.crunch.all();

      if (crunchAccounts.length === 0) {
        console.log(chalk.yellow("\nNo crunch accounts found."));
        return;
      }

      // Sort crunch accounts by name
      crunchAccounts.sort((a, b) => a.account.name.localeCompare(b.account.name));

      // For each crunch, try to fetch its CrunchRegistrationState
      const crunchesWithRegistration = await Promise.all(
        crunchAccounts.map(async (crunchAccount) => {
          // Derive CrunchRegistrationState PDA
          const [registrationStatePda] = PublicKey.findProgramAddressSync(
            [
              Buffer.from(CRUNCH_REGISTRATION_STATE_SEED),
              crunchAccount.publicKey.toBuffer(),
            ],
            this.coordinatorProgram.programId
          );

          let nextIndex: number | null = null;
          try {
            const registrationState =
              await this.coordinatorProgram.account.crunchRegistrationState.fetch(
                registrationStatePda
              );
            nextIndex = registrationState.nextIndex;
          } catch {
            // Registration state may not exist for older crunches
            nextIndex = null;
          }

          return {
            address: crunchAccount.publicKey,
            name: crunchAccount.account.name,
            coordinator: crunchAccount.account.coordinator,
            state: Object.keys(crunchAccount.account.state)[0],
            lastCheckpointIndex: crunchAccount.account.lastCheckpointIndex,
            maxModelsPerCruncher: crunchAccount.account.maxModelsPerCruncher,
            registeredCrunchers: nextIndex,
          };
        })
      );

      if (this.resolvedOptions.output === "json") {
        // JSON output
        this.output({
          totalCrunches: crunchesWithRegistration.length,
          crunches: crunchesWithRegistration.map((c) => ({
            address: c.address.toBase58(),
            name: c.name,
            coordinator: c.coordinator.toBase58(),
            state: c.state,
            lastCheckpointIndex: c.lastCheckpointIndex,
            maxModelsPerCruncher: c.maxModelsPerCruncher,
            registeredCrunchers: c.registeredCrunchers,
          })),
        });
      } else {
        // Table display
        this.displayCrunchesTable(crunchesWithRegistration);
      }

      this.displayActionComplete(`Found ${crunchesWithRegistration.length} crunch accounts`);
    } catch (error) {
      this.handleError(error);
    }
  }

  private displayCrunchesTable(
    crunches: {
      address: PublicKey;
      name: string;
      coordinator: PublicKey;
      state: string;
      lastCheckpointIndex: number;
      maxModelsPerCruncher: number;
      registeredCrunchers: number | null;
    }[]
  ): void {
    console.log(chalk.cyan.bold(`\n📋 All Crunch Accounts`));
    console.log(chalk.gray("═".repeat(140)));

    const table = createTable({
      colWidths: [25, 50, 12, 12, 12, 12, 50],
      head: [
        chalk.yellow("Name"),
        chalk.yellow("Coordinator"),
        chalk.yellow("State"),
        chalk.yellow("Crunchers"),
        chalk.yellow("Checkpoint"),
        chalk.yellow("Max Models"),
        chalk.yellow("Address"),
      ],
    });

    for (const crunch of crunches) {
      // Color code state
      let stateDisplay: string;
      switch (crunch.state.toLowerCase()) {
        case "created":
          stateDisplay = chalk.blue(crunch.state);
          break;
        case "started":
          stateDisplay = chalk.green(crunch.state);
          break;
        case "ended":
          stateDisplay = chalk.yellow(crunch.state);
          break;
        case "drained":
          stateDisplay = chalk.gray(crunch.state);
          break;
        default:
          stateDisplay = chalk.white(crunch.state);
      }

      table.push([
        chalk.white(crunch.name),
        formatAddressWithLink(crunch.coordinator.toBase58(), this.network),
        stateDisplay,
        crunch.registeredCrunchers !== null
          ? chalk.white(crunch.registeredCrunchers.toString())
          : chalk.gray("N/A"),
        chalk.white(crunch.lastCheckpointIndex.toString()),
        chalk.white(crunch.maxModelsPerCruncher.toString()),
        formatAddressWithLink(crunch.address.toBase58(), this.network),
      ]);
    }

    console.log(table.toString());
    console.log(chalk.gray(`\nTotal: ${crunches.length} crunches`));
  }
}
