import { updateCoordinatorEmissionConfigInstruction } from "@crunchdao/sdk";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";

const FRAC_64_MULTIPLIER = 1_000_000_000;
const ENV_KEY = "COORDINATOREMISSIONS";

type PercentTriplet = [number, number, number];
type FracTriplet = [bigint, bigint, bigint];

function parsePercentages(raw: string): PercentTriplet {
  const parts = raw
    .split(/[,\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (parts.length !== 3) {
    throw new Error(
      `Expected exactly 3 comma-separated percentages (got ${parts.length}). Format example: "50,40,10"`
    );
  }

  const values = parts.map((value) => {
    const parsed = parseFloat(value);
    if (isNaN(parsed)) {
      throw new Error(`Invalid percentage value "${value}"`);
    }
    if (parsed < 0) {
      throw new Error("Percentages cannot be negative");
    }
    return parsed;
  }) as PercentTriplet;

  const sum = values[0] + values[1] + values[2];
  if (Math.abs(sum - 100) > 0.0001) {
    throw new Error(`Percentages must sum to 100% (current sum: ${sum.toFixed(2)}%)`);
  }

  return values;
}

function toFrac64(values: PercentTriplet): FracTriplet {
  let [coord, staker, crunchFund] = values.map((value) =>
    BigInt(Math.round(value * (FRAC_64_MULTIPLIER / 100)))
  ) as FracTriplet;

  const total = coord + staker + crunchFund;
  const expected = BigInt(FRAC_64_MULTIPLIER);
  if (total !== expected) {
    const diff = expected - total;
    if (coord >= staker && coord >= crunchFund) {
      coord += diff;
    } else if (staker >= crunchFund) {
      staker += diff;
    } else {
      crunchFund += diff;
    }
  }

  return [coord, staker, crunchFund];
}

export class SetCoordinatorEmissionsCommand extends EnhancedBaseCommand {
  async execute(percentagesArg?: string): Promise<void> {
    try {
      const raw = percentagesArg ?? process.env[ENV_KEY];
      if (!raw) {
        throw new Error(
          `Missing percentages. Pass them as an argument (e.g. "50,40,10") or set the ${ENV_KEY} environment variable.`
        );
      }

      const percentValues = parsePercentages(raw);
      const [coordFrac, stakerFrac, crunchFundFrac] = toFrac64(percentValues);
      const signer = this.getSigner();

      await this.executeOrProposeInstructions(async () => {
        return [
          await updateCoordinatorEmissionConfigInstruction(
            this.coordinatorPoolProgram,
            signer,
            coordFrac,
            stakerFrac,
            crunchFundFrac
          ),
        ];
      }, `Setting coordinator emissions to ${percentValues.join("% / ")}%`);

      if (!this.isMultisigMode()) {
        this.success("Coordinator emission percentages updated", {
          coordinatorAddress: signer.toBase58(),
          coordinatorPercentage: `${percentValues[0]}%`,
          stakerPercentage: `${percentValues[1]}%`,
          crunchFundPercentage: `${percentValues[2]}%`,
          rawValues: {
            coordinatorPct: coordFrac.toString(),
            stakerPct: stakerFrac.toString(),
            crunchFundPct: crunchFundFrac.toString(),
          },
          source: percentagesArg ? "argument" : ENV_KEY,
        });
      }
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}
