import { updateCoordinatorEmissionConfigInstruction } from "@crunchdao/sdk";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";

// FRAC_64_MULTIPLIER from the coordinator pool program (9 decimal places)
const FRAC_64_MULTIPLIER = 1_000_000_000;

export class SetEmissionConfigCommand extends EnhancedBaseCommand {
  async execute(coordinatorPct: string, stakerPct: string, crunchFundPct: string): Promise<void> {
    try {
      // Parse percentages
      const coordPct = parseFloat(coordinatorPct);
      const stakePct = parseFloat(stakerPct);
      const fundPct = parseFloat(crunchFundPct);

      // Validate percentages
      if (isNaN(coordPct) || isNaN(stakePct) || isNaN(fundPct)) {
        throw new Error("All percentages must be valid numbers");
      }

      if (coordPct < 0 || stakePct < 0 || fundPct < 0) {
        throw new Error("Percentages cannot be negative");
      }

      // Check that sum equals 100%
      const sum = coordPct + stakePct + fundPct;
      if (Math.abs(sum - 100) > 0.0001) {
        // Allow small floating point errors
        throw new Error(`Percentages must sum to 100% (current sum: ${sum.toFixed(2)}%)`);
      }

      // Convert percentages to FRAC_64 format (percentage * 10^7, since 100% = 10^9)
      let coordinatorPctBN = BigInt(Math.round(coordPct * (FRAC_64_MULTIPLIER / 100)));
      let stakerPctBN = BigInt(Math.round(stakePct * (FRAC_64_MULTIPLIER / 100)));
      let crunchFundPctBN = BigInt(Math.round(fundPct * (FRAC_64_MULTIPLIER / 100)));

      // Ensure the sum is exactly FRAC_64_MULTIPLIER (handle rounding)
      const totalBN = coordinatorPctBN + stakerPctBN + crunchFundPctBN;
      const expectedBN = BigInt(FRAC_64_MULTIPLIER);

      if (totalBN !== expectedBN) {
        const diff = expectedBN - totalBN;
        // Adjust the largest value to ensure exact sum (mutating in place)
        if (coordinatorPctBN >= stakerPctBN && coordinatorPctBN >= crunchFundPctBN) {
          coordinatorPctBN += diff;
        } else if (stakerPctBN >= crunchFundPctBN) {
          stakerPctBN += diff;
        } else {
          crunchFundPctBN += diff;
        }
      }

      const coordinator = this.getSigner();

      await this.executeOrProposeInstructions(async () => {
        return [
          await updateCoordinatorEmissionConfigInstruction(
            this.coordinatorPoolProgram,
            coordinator,
            coordinatorPctBN,
            stakerPctBN,
            crunchFundPctBN
          ),
        ];
      }, `Setting emission config: ${coordPct}% coordinator, ${stakePct}% staker, ${fundPct}% crunch fund`);

      if (!this.isMultisigMode()) {
        this.success("Emission config updated successfully", {
          coordinatorAddress: coordinator.toBase58(),
          coordinatorPercentage: `${coordPct}%`,
          stakerPercentage: `${stakePct}%`,
          crunchFundPercentage: `${fundPct}%`,
          rawValues: {
            coordinatorPct: coordinatorPctBN.toString(),
            stakerPct: stakerPctBN.toString(),
            crunchFundPct: crunchFundPctBN.toString(),
          },
        });
      }
    } catch (error) {
      this.handleTransactionError(error);
    }
  }
}
