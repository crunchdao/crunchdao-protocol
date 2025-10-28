import { BaseCommand } from "@crunchdao/shared-cli";
import { formatAddressWithLink, createTable } from "@crunchdao/shared-cli";
import {
  getCoordinatorPoolConfig,
  CoordinatorPoolDataProxy,
  getCoordinatorPoolDataProxy,
  formatCrunch,
} from "@crunchdao/sdk";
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
      const coordinatorsCount = coordinatorPoolData.getCoordinators().length;

      // Process delegation states
      const nonZeroDelegations = coordinatorPoolData.getDelegations()?.length ?? 0;
      const nonZeroSelfDelegations = coordinatorPoolData.getSelfDelegations()?.length ?? 0;

      // Process events
      const activeEventsCount = coordinatorPoolData.getNumEvents();

      if (this.resolvedOptions.output === "json") {
        // JSON output
        this.output({
          address: coordinatorPoolDataAddress.toBase58(),
          lastUpdatedEpoch: coordinatorPoolData.getLastUpdatedEpoch().toString(),
          claimableRewards: coordinatorPoolData.getClaimableRewards().toString(),
          coordinators: coordinatorPoolData.getCoordinators().map((pk: PublicKey) => pk.toBase58()),
          delegations: coordinatorPoolData.getDelegations()!.map((ds: any) => ({
            totalDelegation: ds.totalDelegation.toString(),
            deltaDelegation: ds.deltaDelegation.toString(),
          })),
          selfDelegations: coordinatorPoolData.getSelfDelegations()!.map((ds: any) => ({
            totalDelegation: ds.totalDelegation.toString(),
            deltaDelegation: ds.deltaDelegation.toString(),
          })),
          events: coordinatorPoolData.getEvents().map((event: any) => ({
            epoch: event.epoch.toString(),
            y: event.y.toString(),
            eventData: event.eventData.map((data: any) => ({
              selfRewardRatio: data.selfRewardRatio.toString(),
              otherRewardRatio: data.otherRewardRatio.toString(),
            })),
          })),
          numEvents: coordinatorPoolData.getEvents().length.toString(),
        });
      } else {
        // Interactive display
        await this.displayInteractive(
          coordinatorPoolDataAddress,
          coordinatorPoolData,
          coordinatorsCount,
          nonZeroDelegations,
          nonZeroSelfDelegations,
          Number(activeEventsCount)
        );
      }

      this.displayActionComplete("Coordinator Pool Data fetched");
    } catch (error) {
      console.error("❌ Error fetching coordinator pool data:", error);
      throw error;
    }
  }

  private async fetchPoolData(): Promise<CoordinatorPoolDataProxy> {
    this.lastUpdated = new Date();
    return await getCoordinatorPoolDataProxy(this.coordinatorPoolProgram);
  }

  private async displayInteractive(
    address: PublicKey,
    initialData: CoordinatorPoolDataProxy,
    coordinatorsCount: number,
    nonZeroDelegations: number,
    nonZeroSelfDelegations: number,
    activeEventsCount: number
  ): Promise<void> {
    let data = initialData;
    let counts = {
      coordinators: coordinatorsCount,
      delegations: nonZeroDelegations,
      selfDelegations: nonZeroSelfDelegations,
      events: activeEventsCount,
    };

    while (true) {
      const sections = [
        { key: "c", name: "coordinators", label: "Coordinators", count: counts.coordinators },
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
        [chalk.yellow("Last Updated Epoch"), chalk.white(data.getLastUpdatedEpoch().toString())],
        [
          chalk.yellow("Claimable Rewards"),
          chalk.green(formatCrunch(data.getClaimableRewards()) + " CRNCH"),
        ],
        [chalk.yellow("Total Events"), chalk.white(data.getNumEvents().toString())],
        [chalk.yellow("Data Refreshed"), chalk.gray(this.lastUpdated.toLocaleTimeString())]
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
          counts.coordinators = data.getCoordinators().length;
          counts.delegations = data.getDelegations()!.length;
          counts.selfDelegations = data.getSelfDelegations()!.length;
          counts.events = data.getEvents().length;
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

  private displaySection(
    sectionName: string,
    data: CoordinatorPoolDataProxy,
    activeEventsCount: number
  ): void {
    console.log(chalk.cyan.bold(`\n🔍 ${sectionName.toUpperCase()}`));
    console.log(chalk.gray("─".repeat(80)));

    switch (sectionName) {
      case "coordinators":
        this.displayCoordinators(data.getCoordinators());
        break;
      case "delegations":
        this.displayDelegations(data.getDelegations()!);
        break;
      case "selfDelegations":
        this.displayDelegations(data.getSelfDelegations()!);
        break;
      case "events":
        this.displayEvents(data.getEvents()!, activeEventsCount);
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
    const table = createTable({ colWidths: [8, 30, 30] });
    table.push([
      chalk.yellow("Index"),
      chalk.yellow("Total Delegation"),
      chalk.yellow("Delta Delegation"),
    ]);

    delegations.forEach((delState, index) => {
      if (delState.totalDelegation !== 0 || delState.deltaDelegation !== 0) {
        table.push([
          chalk.white(index.toString()),
          chalk.green(formatCrunch(delState.totalDelegation) + " CRNCH"),
          delState.deltaDelegation >= 0
            ? chalk.cyan("+" + formatCrunch(delState.deltaDelegation) + " CRNCH")
            : chalk.red(formatCrunch(delState.deltaDelegation) + " CRNCH"),
        ]);
      }
    });

    console.log(table.toString());
  }

  private displayEvents(events: any[], activeCount: number): void {
    const table = createTable({ colWidths: [8, 15, 20] });
    table.push([chalk.yellow("Index"), chalk.yellow("Epoch"), chalk.yellow("Y")]);

    // Show most recent events first (up to 20)
    const startIndex = Math.max(0, activeCount - 20);
    for (let i = activeCount - 1; i >= startIndex; i--) {
      const event = events[i % MAX_EVENTS];
      if (event && event.epoch !== 0) {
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

    // Display event data for most recent event
    if (activeCount > 0) {
      const mostRecentEvent = events[(activeCount - 1) % MAX_EVENTS];
      if (mostRecentEvent && mostRecentEvent.eventData) {
        console.log(
          chalk.cyan.bold(
            "\n📊 Event Data for Most Recent Event (Epoch " + mostRecentEvent.epoch + ")"
          )
        );
        console.log(chalk.gray("─".repeat(80)));

        const eventDataTable = createTable({ colWidths: [10, 25, 25] });
        eventDataTable.push([
          chalk.yellow("Coord #"),
          chalk.yellow("Self Reward Ratio"),
          chalk.yellow("Other Reward Ratio"),
        ]);

        mostRecentEvent.eventData.forEach((data: any, idx: number) => {
          // Only show non-zero entries
          if (data.selfRewardRatio !== 0 || data.otherRewardRatio !== 0) {
            eventDataTable.push([
              chalk.white(idx.toString()),
              chalk.green(data.selfRewardRatio.toString()),
              chalk.cyan(data.otherRewardRatio.toString()),
            ]);
          }
        });

        console.log(eventDataTable.toString());
      }
    }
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
