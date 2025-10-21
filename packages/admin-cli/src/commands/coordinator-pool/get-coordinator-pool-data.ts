import { BaseCommand } from "@crunchdao/shared-cli";
import { formatAddressWithLink, createTable } from "@crunchdao/shared-cli";
import { getCoordinatorPoolConfig, getCoordinatorPoolData } from "@crunchdao/sdk";
import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import * as readline from "readline";

// Constants from Rust code
const MAX_EVENTS = 52;

export class GetCoordinatorPoolDataCommand extends BaseCommand {
  private expandedSections: Set<string> = new Set();
  private lastUpdated: Date = new Date();

  async execute(): Promise<void> {
    try {
      this.displayAction("Fetching Coordinator Pool Data");

      // Get the config which contains the coordinator_pool_data address
      const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
      const coordinatorPoolDataAddress = config.coordinatorPoolData;

      // Fetch the coordinator pool data account using the SDK method
      const coordinatorPoolData = await this.fetchPoolData();

      // Count non-default public keys
      const coordinatorsCount = this.countNonDefaultPubkeys(coordinatorPoolData.coordinators);
      const stakeAccountsCount = this.countNonDefaultPubkeys(
        coordinatorPoolData.coordinatorStakeAccounts
      );

      // Process delegation states
      const nonZeroDelegations = this.countNonZeroDelegations(coordinatorPoolData.delState);
      const nonZeroSelfDelegations = this.countNonZeroDelegations(coordinatorPoolData.selfDelState);

      // Process events
      const activeEventsCount = Math.min(coordinatorPoolData.numEvents.toNumber(), MAX_EVENTS);

      if (this.resolvedOptions.output === "json") {
        // JSON output
        this.output({
          address: coordinatorPoolDataAddress.toBase58(),
          lastUpdatedEpoch: coordinatorPoolData.lastUpdatedEpoch.toString(),
          claimableRewards: coordinatorPoolData.claimableRewards.toString(),
          coordinators: coordinatorPoolData.coordinators
            .filter((pk: PublicKey) => !pk.equals(PublicKey.default))
            .map((pk: PublicKey) => pk.toBase58()),
          coordinatorStakeAccounts: coordinatorPoolData.coordinatorStakeAccounts
            .filter((pk: PublicKey) => !pk.equals(PublicKey.default))
            .map((pk: PublicKey) => pk.toBase58()),
          delegations: coordinatorPoolData.delState
            .filter((ds: any) => ds.totalDelegation.toNumber() !== 0 || ds.deltaDelegation.toNumber() !== 0)
            .map((ds: any) => ({
              totalDelegation: ds.totalDelegation.toString(),
              deltaDelegation: ds.deltaDelegation.toString(),
            })),
          selfDelegations: coordinatorPoolData.selfDelState
            .filter((ds: any) => ds.totalDelegation.toNumber() !== 0 || ds.deltaDelegation.toNumber() !== 0)
            .map((ds: any) => ({
              totalDelegation: ds.totalDelegation.toString(),
              deltaDelegation: ds.deltaDelegation.toString(),
            })),
          events: coordinatorPoolData.events
            .slice(0, activeEventsCount)
            .map((event: any) => ({
              epoch: event.epoch.toString(),
              y: event.y.toString(),
            })),
          numEvents: coordinatorPoolData.numEvents.toString(),
        });
      } else {
        // Interactive display
        await this.displayInteractive(
          coordinatorPoolDataAddress,
          coordinatorPoolData,
          coordinatorsCount,
          stakeAccountsCount,
          nonZeroDelegations,
          nonZeroSelfDelegations,
          activeEventsCount
        );
      }

      this.displayActionComplete("Coordinator Pool Data fetched");
    } catch (error) {
      console.error("❌ Error fetching coordinator pool data:", error);
      throw error;
    }
  }

  private async fetchPoolData(): Promise<any> {
    this.lastUpdated = new Date();
    return await getCoordinatorPoolData(this.coordinatorPoolProgram);
  }

  private countNonDefaultPubkeys(pubkeys: PublicKey[]): number {
    return pubkeys.filter((pk) => !pk.equals(PublicKey.default)).length;
  }

  private countNonZeroDelegations(delegations: any[]): number {
    return delegations.filter(
      (ds) => ds.totalDelegation.toNumber() !== 0 || ds.deltaDelegation.toNumber() !== 0
    ).length;
  }

  private async displayInteractive(
    address: PublicKey,
    initialData: any,
    coordinatorsCount: number,
    stakeAccountsCount: number,
    nonZeroDelegations: number,
    nonZeroSelfDelegations: number,
    activeEventsCount: number
  ): Promise<void> {
    let data = initialData;
    let counts = {
      coordinators: coordinatorsCount,
      stakeAccounts: stakeAccountsCount,
      delegations: nonZeroDelegations,
      selfDelegations: nonZeroSelfDelegations,
      events: activeEventsCount,
    };

    while (true) {
      const sections = [
        { key: "c", name: "coordinators", label: "Coordinators", count: counts.coordinators },
        {
          key: "s",
          name: "stakeAccounts",
          label: "Coordinator Stake Accounts",
          count: counts.stakeAccounts,
        },
        { key: "d", name: "delegations", label: "Delegation States", count: counts.delegations },
        {
          key: "f",
          name: "selfDelegations",
          label: "Self Delegation States",
          count: counts.selfDelegations,
        },
        { key: "e", name: "events", label: "Events", count: counts.events },
      ];
      console.clear();

      // Header
      console.log(chalk.cyan.bold("\n📊 Coordinator Pool Data"));
      console.log(chalk.gray("═".repeat(80)));

      // Main info
      const mainTable = createTable({ colWidths: [30, 50] });
      mainTable.push(
        [chalk.yellow("Address"), formatAddressWithLink(address.toBase58(), this.network)],
        [
          chalk.yellow("Last Updated Epoch"),
          chalk.white(data.lastUpdatedEpoch.toString()),
        ],
        [
          chalk.yellow("Claimable Rewards"),
          chalk.green(data.claimableRewards.toString()),
        ],
        [chalk.yellow("Total Events"), chalk.white(data.numEvents.toString())],
        [
          chalk.yellow("Data Refreshed"),
          chalk.gray(this.lastUpdated.toLocaleTimeString()),
        ]
      );
      console.log(mainTable.toString());

      // Array sections with counts
      console.log(chalk.cyan.bold("\n📋 Array Sections (Press key to toggle)"));
      console.log(chalk.gray("─".repeat(80)));

      const sectionsTable = createTable({ colWidths: [5, 35, 15, 25] });
      sectionsTable.push([
        chalk.yellow("Key"),
        chalk.yellow("Section"),
        chalk.yellow("Count"),
        chalk.yellow("Status"),
      ]);

      for (const section of sections) {
        const isExpanded = this.expandedSections.has(section.name);
        sectionsTable.push([
          chalk.cyan(`[${section.key}]`),
          chalk.white(section.label),
          chalk.white(section.count.toString()),
          isExpanded ? chalk.green("● Expanded") : chalk.gray("○ Collapsed"),
        ]);
      }

      console.log(sectionsTable.toString());

      // Display expanded sections
      for (const section of sections) {
        if (this.expandedSections.has(section.name)) {
          this.displaySection(section.name, data, counts.events);
        }
      }

      // Controls
      console.log(chalk.gray("\n" + "─".repeat(80)));
      console.log(
        chalk.yellow("Press:"),
        chalk.cyan("[c/s/d/f/e]"),
        "to toggle sections,",
        chalk.cyan("[a]"),
        "to expand all,",
        chalk.cyan("[n]"),
        "to collapse all"
      );
      console.log(
        chalk.yellow("       "),
        chalk.cyan("[r]"),
        "to reload data,",
        chalk.cyan("[q]"),
        "to quit"
      );

      // Wait for keypress
      const key = await this.waitForKeypress();

      if (key === "q") {
        console.log(chalk.gray("\n" + "═".repeat(80)));
        break;
      } else if (key === "r") {
        // Reload data
        console.log(chalk.yellow("\n🔄 Reloading pool data..."));
        try {
          data = await this.fetchPoolData();
          // Recalculate counts
          counts.coordinators = this.countNonDefaultPubkeys(data.coordinators);
          counts.stakeAccounts = this.countNonDefaultPubkeys(data.coordinatorStakeAccounts);
          counts.delegations = this.countNonZeroDelegations(data.delState);
          counts.selfDelegations = this.countNonZeroDelegations(data.selfDelState);
          counts.events = Math.min(data.numEvents.toNumber(), MAX_EVENTS);
        } catch (error) {
          console.error(chalk.red("❌ Error reloading data:"), error);
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      } else if (key === "a") {
        sections.forEach((s) => this.expandedSections.add(s.name));
      } else if (key === "n") {
        this.expandedSections.clear();
      } else {
        const section = sections.find((s) => s.key === key);
        if (section) {
          if (this.expandedSections.has(section.name)) {
            this.expandedSections.delete(section.name);
          } else {
            this.expandedSections.add(section.name);
          }
        }
      }
    }
  }

  private displaySection(sectionName: string, data: any, activeEventsCount: number): void {
    console.log(chalk.cyan.bold(`\n🔍 ${sectionName.toUpperCase()}`));
    console.log(chalk.gray("─".repeat(80)));

    switch (sectionName) {
      case "coordinators":
        this.displayCoordinators(data.coordinators);
        break;
      case "stakeAccounts":
        this.displayStakeAccounts(data.coordinatorStakeAccounts);
        break;
      case "delegations":
        this.displayDelegations(data.delState);
        break;
      case "selfDelegations":
        this.displayDelegations(data.selfDelState);
        break;
      case "events":
        this.displayEvents(data.events, activeEventsCount);
        break;
    }
  }

  private displayCoordinators(coordinators: PublicKey[]): void {
    const table = createTable({ colWidths: [8, 70] });
    table.push([chalk.yellow("Index"), chalk.yellow("Coordinator")]);

    coordinators.forEach((coordinator, index) => {
      if (!coordinator.equals(PublicKey.default)) {
        table.push([
          chalk.white(index.toString()),
          formatAddressWithLink(coordinator.toBase58(), this.network),
        ]);
      }
    });

    console.log(table.toString());
  }

  private displayStakeAccounts(stakeAccounts: PublicKey[]): void {
    const table = createTable({ colWidths: [8, 70] });
    table.push([chalk.yellow("Index"), chalk.yellow("Stake Account")]);

    stakeAccounts.forEach((account, index) => {
      if (!account.equals(PublicKey.default)) {
        table.push([
          chalk.white(index.toString()),
          formatAddressWithLink(account.toBase58(), this.network),
        ]);
      }
    });

    console.log(table.toString());
  }

  private displayDelegations(delegations: any[]): void {
    const table = createTable({ colWidths: [8, 25, 25] });
    table.push([
      chalk.yellow("Index"),
      chalk.yellow("Total Delegation"),
      chalk.yellow("Delta Delegation"),
    ]);

    delegations.forEach((delState, index) => {
      if (
        delState.totalDelegation.toNumber() !== 0 ||
        delState.deltaDelegation.toNumber() !== 0
      ) {
        table.push([
          chalk.white(index.toString()),
          chalk.green(delState.totalDelegation.toString()),
          delState.deltaDelegation.toNumber() >= 0
            ? chalk.cyan("+" + delState.deltaDelegation.toString())
            : chalk.red(delState.deltaDelegation.toString()),
        ]);
      }
    });

    console.log(table.toString());
  }

  private displayEvents(events: any[], activeCount: number): void {
    const table = createTable({ colWidths: [8, 25, 25] });
    table.push([chalk.yellow("Index"), chalk.yellow("Epoch"), chalk.yellow("Y")]);

    // Show most recent events first (up to 20)
    const startIndex = Math.max(0, activeCount - 20);
    for (let i = activeCount - 1; i >= startIndex; i--) {
      const event = events[i % MAX_EVENTS];
      if (event && event.epoch.toNumber() !== 0) {
        table.push([
          chalk.white(i.toString()),
          chalk.white(event.epoch.toString()),
          chalk.green(event.y.toString()),
        ]);
      }
    }

    if (activeCount > 20) {
      console.log(chalk.gray(`\nShowing most recent 20 of ${activeCount} events`));
    }

    console.log(table.toString());
  }

  private waitForKeypress(): Promise<string> {
    return new Promise((resolve) => {
      readline.emitKeypressEvents(process.stdin);
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(true);
      }

      const onKeypress = (str: string, key: any) => {
        // Cleanup
        process.stdin.removeListener("keypress", onKeypress);
        if (process.stdin.isTTY) {
          process.stdin.setRawMode(false);
        }

        if (key && key.ctrl && key.name === "c") {
          process.exit();
        }

        resolve(str?.toLowerCase() || "");
      };

      process.stdin.once("keypress", onKeypress);
    });
  }
}
