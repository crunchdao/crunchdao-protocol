import { SetCrunchEmissionConfigCommand } from "./set-crunch-emission-config";

const ENV_KEY = "CRUNCHFUNDCONFIG";

function parseFundConfig(raw: string): [string, string, string] {
  const parts = raw
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length !== 3) {
    throw new Error(
      `Expected exactly 3 comma-separated integer amounts (got ${parts.length}). Format example: "1000000,500000,250000"`
    );
  }

  parts.forEach((value) => {
    if (!/^\d+$/.test(value)) {
      throw new Error(`Invalid amount "${value}". Amounts must be non-negative integers.`);
    }
  });

  return parts as [string, string, string];
}

export class SetCrunchFundConfigCommand extends SetCrunchEmissionConfigCommand {
  async execute(crunchName: string, amountsArg?: string): Promise<void> {
    const raw = amountsArg ?? process.env[ENV_KEY];
    if (!raw) {
      throw new Error(
        `Missing crunch fund config amounts. Pass them as a comma-separated argument (e.g. "1000000,500000,250000") or set the ${ENV_KEY} environment variable.`
      );
    }

    const [cruncher, dataprovider, compute] = parseFundConfig(raw);
    await super.execute(crunchName, cruncher, dataprovider, compute);
  }
}
