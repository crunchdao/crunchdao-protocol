import { PublicKey } from "@solana/web3.js";
import { getCoordinator, getCoordinatorPoolData } from "@crunchdao/sdk";
import { BaseCommand } from "@crunchdao/shared-cli";

// FRAC_64_MULTIPLIER from the coordinator pool program (9 decimal places)
const FRAC_64_MULTIPLIER = 1_000_000_000n;

export class GetCommand extends BaseCommand {
  async execute(owner?: string): Promise<void> {
    try {
      const ownerAddress = owner ? owner : this.provider.wallet.publicKey.toBase58();
      const ownerPubkey = new PublicKey(ownerAddress);

      // Get coordinator data
      const coordinator = await getCoordinator(
        this.coordinatorProgram,
        ownerPubkey
      );

      // Get coordinator pool data to check registration
      const poolData = await getCoordinatorPoolData(this.coordinatorPoolProgram);

      // Check if coordinator is registered in pool
      const coordinatorIndex = poolData.coordinators.findIndex((c) => c.equals(ownerPubkey));
      const isRegistered = coordinatorIndex !== -1;

      // Build output object
      const output: any = {
        ...coordinator,
        pool: {
          registered: isRegistered,
        },
      };

      // If registered, add emission config
      if (isRegistered) {
        const emissionConfig = poolData.coordinatorEmissionsConfig[coordinatorIndex];

        // Convert to percentages for display
        const coordinatorPct = (Number(emissionConfig.coordinatorPct) / Number(FRAC_64_MULTIPLIER)) * 100;
        const stakerPct = (Number(emissionConfig.stakerPct) / Number(FRAC_64_MULTIPLIER)) * 100;
        const crunchFundPct = (Number(emissionConfig.crunchFundPct) / Number(FRAC_64_MULTIPLIER)) * 100;

        output.pool.index = coordinatorIndex;
        output.pool.emissionConfig = {
          coordinatorPct: `${coordinatorPct}%`,
          stakerPct: `${stakerPct}%`,
          crunchFundPct: `${crunchFundPct}%`,
          raw: {
            coordinatorPct: emissionConfig.coordinatorPct.toString(),
            stakerPct: emissionConfig.stakerPct.toString(),
            crunchFundPct: emissionConfig.crunchFundPct.toString(),
          },
        };
      }

      this.output(output);
    } catch (error) {
      this.handleError(error);
    }
  }
}
