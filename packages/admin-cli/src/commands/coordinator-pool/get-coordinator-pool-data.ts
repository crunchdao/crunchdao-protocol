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
const FRAC_64_MULTIPLIER = 1_000_000_000n;

type SectionCounts = {
  coordinators: number;
  delegations: number;
  selfDelegations: number;
  events: number;
  coordinatorEmissions: number;
  crunchFundConfigs: number;
  fundBudgets: number;
  slashEvents: number;
};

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
      const snapshot = await coordinatorPoolData.getData();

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
            y: event.totalEmission.toString(),
            eventData: event.eventData.map((data: any) => ({
              selfRewardRatio: data.selfRewardRatio.toString(),
              otherRewardRatio: data.otherRewardRatio.toString(),
            })),
          })),
          numEvents: coordinatorPoolData.getEvents().length.toString(),
          coordinatorEmissionsConfig: snapshot.coordinatorEmissionsConfig.map((cfg) => ({
            coordinatorPct: cfg.coordinatorPct.toString(),
            stakerPct: cfg.stakerPct.toString(),
            crunchFundPct: cfg.crunchFundPct.toString(),
          })),
          coordinatorCrunchFundConfig: snapshot.coordinatorCrunchFundConfig.map((configs) =>
            configs.map((cfg) => ({
              crunch: cfg.crunch.toBase58(),
              cruncherEmissionAmount: cfg.cruncherEmissionAmount.toString(),
              dataproviderEmissionAmount: cfg.dataproviderEmissionAmount.toString(),
              computeProviderEmissionAmount: cfg.computeProviderEmissionAmount.toString(),
            }))
          ),
          fundBudget: snapshot.fundBudget.map((budget) => ({
            crunchBalance: budget.crunchBalance.toString(),
            coordinatorBalance: budget.coordinatorBalance.toString(),
            delegatorBalance: budget.delegatorBalance.toString(),
            numEvents: budget.numEvents.toString(),
            events: budget.events.map((event) => ({
              epoch: event.epoch.toString(),
              crunchEmission: event.crunchEmission.toString(),
              coordinatorEmission: event.coordinatorEmission.toString(),
              delegatorEmission: event.delegatorEmission.toString(),
              crunchSpent: event.crunchSpent.toString(),
              coordinatorSpent: event.coordinatorSpent.toString(),
              delegatorSpent: event.delegatorSpent.toString(),
            })),
          })),
          numSlashEvents: snapshot.numSlashEvents.map((value) => value.toString()),
        });
      } else {
        // Interactive display
        await this.displayInteractive(coordinatorPoolDataAddress, coordinatorPoolData);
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
    initialData: CoordinatorPoolDataProxy
  ): Promise<void> {
    let data = initialData;
    let counts = this.calculateCounts(data);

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
        {
          key: "m",
          name: "coordinatorEmissions",
          label: "Coordinator Emission Configs",
          count: counts.coordinatorEmissions,
        },
        {
          key: "k",
          name: "crunchFundConfig",
          label: "Crunch Fund Configs",
          count: counts.crunchFundConfigs,
        },
        {
          key: "b",
          name: "fundBudget",
          label: "Fund Budgets",
          count: counts.fundBudgets,
        },
        {
          key: "l",
          name: "slashEvents",
          label: "Slash Events",
          count: counts.slashEvents,
        },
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
          this.displaySection(section.name, data, counts);
        }
      }

      // Controls
      console.log(chalk.gray("\n" + "─".repeat(80)));
      console.log(
        chalk.yellow("Press a listed key to toggle sections,"),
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
          counts = this.calculateCounts(data);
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
    counts: SectionCounts
  ): void {
    console.log(chalk.cyan.bold(`\n🔍 ${sectionName.toUpperCase()}`));
    console.log(chalk.gray("─".repeat(80)));

    const snapshot = data.getSnapshot();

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
        this.displayEvents(data.getEvents()!, counts.events);
        break;
      case "coordinatorEmissions":
        this.displayCoordinatorEmissions(
          snapshot.coordinatorEmissionsConfig,
          snapshot.coordinators
        );
        break;
      case "crunchFundConfig":
        this.displayCrunchFundConfig(snapshot.coordinatorCrunchFundConfig, snapshot.coordinators);
        break;
      case "fundBudget":
        this.displayFundBudgets(snapshot.fundBudget, snapshot.coordinators);
        break;
      case "slashEvents":
        this.displaySlashEvents(snapshot.numSlashEvents, snapshot.coordinators);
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

  private displayCoordinatorEmissions(configs: any[], coordinators: PublicKey[]): void {
    const table = createTable({ colWidths: [8, 40, 15, 15, 15] });
    table.push([
      chalk.yellow("Index"),
      chalk.yellow("Coordinator"),
      chalk.yellow("Coordinator %"),
      chalk.yellow("Staker %"),
      chalk.yellow("Crunch Fund %"),
    ]);

    configs.forEach((config, index) => {
      if (!this.coordinatorExists(coordinators, index)) {
        return;
      }

      table.push([
        chalk.white(index.toString()),
        formatAddressWithLink(coordinators[index]!.toBase58(), this.network),
        chalk.green(this.formatPercent(config.coordinatorPct)),
        chalk.cyan(this.formatPercent(config.stakerPct)),
        chalk.magenta(this.formatPercent(config.crunchFundPct)),
      ]);
    });

    console.log(table.toString());
  }

  private displayCrunchFundConfig(configs: any[][], coordinators: PublicKey[]): void {
    const table = createTable({ colWidths: [8, 8, 35, 20, 20, 20] });
    table.push([
      chalk.yellow("Coord"),
      chalk.yellow("Slot"),
      chalk.yellow("Crunch"),
      chalk.yellow("Cruncher"),
      chalk.yellow("Dataprovider"),
      chalk.yellow("Compute"),
    ]);

    configs.forEach((crunchConfigs, coordIndex) => {
      if (!this.coordinatorExists(coordinators, coordIndex)) {
        return;
      }

      crunchConfigs.forEach((config, crunchIndex) => {
        if (config.crunch.equals(PublicKey.default)) {
          return;
        }

        table.push([
          chalk.white(coordIndex.toString()),
          chalk.white(crunchIndex.toString()),
          formatAddressWithLink(config.crunch.toBase58(), this.network),
          chalk.green(formatCrunch(config.cruncherEmissionAmount) + " CRNCH"),
          chalk.cyan(formatCrunch(config.dataproviderEmissionAmount) + " CRNCH"),
          chalk.magenta(formatCrunch(config.computeProviderEmissionAmount) + " CRNCH"),
        ]);
      });
    });

    console.log(table.toString());
  }

  private displayFundBudgets(budgets: any[], coordinators: PublicKey[]): void {
    const table = createTable({ colWidths: [8, 35, 18, 18, 18, 12] });
    table.push([
      chalk.yellow("Coord"),
      chalk.yellow("Coordinator"),
      chalk.yellow("Crunch Bal"),
      chalk.yellow("Coord Bal"),
      chalk.yellow("Delegator Bal"),
      chalk.yellow("# Events"),
    ]);

    budgets.forEach((budget, coordIndex) => {
      if (!this.coordinatorExists(coordinators, coordIndex)) {
        return;
      }

      const hasBalance =
        budget.crunchBalance !== 0n ||
        budget.coordinatorBalance !== 0n ||
        budget.delegatorBalance !== 0n;
      const hasEvents = budget.numEvents !== 0n;

      if (!hasBalance && !hasEvents) {
        return;
      }

      table.push([
        chalk.white(coordIndex.toString()),
        formatAddressWithLink(coordinators[coordIndex]!.toBase58(), this.network),
        chalk.green(formatCrunch(budget.crunchBalance) + " CRNCH"),
        chalk.cyan(formatCrunch(budget.coordinatorBalance) + " CRNCH"),
        chalk.magenta(formatCrunch(budget.delegatorBalance) + " CRNCH"),
        chalk.white(budget.numEvents.toString()),
      ]);
    });

    console.log(table.toString());
  }

  private displaySlashEvents(numSlashEvents: bigint[], coordinators: PublicKey[]): void {
    const table = createTable({ colWidths: [8, 40, 20] });
    table.push([chalk.yellow("Coord"), chalk.yellow("Coordinator"), chalk.yellow("Slash Events")]);

    numSlashEvents.forEach((count, coordIndex) => {
      if (!this.coordinatorExists(coordinators, coordIndex)) {
        return;
      }

      if (count === 0n) {
        return;
      }

      table.push([
        chalk.white(coordIndex.toString()),
        formatAddressWithLink(coordinators[coordIndex]!.toBase58(), this.network),
        chalk.white(count.toString()),
      ]);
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
          chalk.green(event.totalEmission.toString()),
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

  private coordinatorExists(coordinators: PublicKey[], index: number): boolean {
    const coordinator = coordinators[index];
    return !!coordinator && !coordinator.equals(PublicKey.default);
  }

  private formatPercent(value: bigint | number): string {
    const numeric = typeof value === "bigint" ? Number(value) : value;
    const percent = (numeric / Number(FRAC_64_MULTIPLIER)) * 100;
    return `${percent.toFixed(2)}%`;
  }

  private calculateCounts(data: CoordinatorPoolDataProxy): SectionCounts {
    const snapshot = data.getSnapshot();
    const getExists = (index: number) => this.coordinatorExists(snapshot.coordinators, index);

    const crunchFundConfigs = snapshot.coordinatorCrunchFundConfig.reduce(
      (total, configs, coordIndex) => {
        if (!getExists(coordIndex)) {
          return total;
        }
        const active = configs.filter((config) => !config.crunch.equals(PublicKey.default)).length;
        return total + active;
      },
      0
    );

    const fundBudgets = snapshot.fundBudget.filter((budget, coordIndex) => {
      if (!getExists(coordIndex)) {
        return false;
      }
      const hasBalance =
        budget.crunchBalance !== 0n ||
        budget.coordinatorBalance !== 0n ||
        budget.delegatorBalance !== 0n;
      const hasEvents = budget.numEvents !== 0n;
      return hasBalance || hasEvents;
    }).length;

    const slashEvents = snapshot.numSlashEvents.filter(
      (count, coordIndex) => getExists(coordIndex) && count !== 0n
    ).length;

    const coordinatorEmissions = snapshot.coordinatorEmissionsConfig.filter((_, index) =>
      getExists(index)
    ).length;

    return {
      coordinators: data.getCoordinators().length,
      delegations: data.getDelegations()!.length,
      selfDelegations: data.getSelfDelegations()!.length,
      events: Number(data.getNumEvents()),
      coordinatorEmissions,
      crunchFundConfigs,
      fundBudgets,
      slashEvents,
    };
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
