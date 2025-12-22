import { BN } from "@coral-xyz/anchor";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";
import {
  CrunchAccountServiceWithContext,
  getCoordinatorAddress,
  getCoordinatorPoolConfig,
} from "@crunchdao/sdk";

export class SetCrunchFundConfigCommand extends EnhancedBaseCommand {
  async execute(
    crunchName: string,
    cruncherPct: string,
    dataproviderPct: string,
    computeProviderPct: string
  ): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    try {
      const crunch = await crunchAccountService.getCrunch(crunchAddress);
      const signerWallet = this.getSigner();
      const coordinatorPDA = getCoordinatorAddress(signerWallet);

      if (!crunch.coordinator.equals(coordinatorPDA)) {
        const customError = this.createEnhancedError(
          `Crunch "${crunchName}" does not belong to your coordinator account. Crunch owner: ${crunch.coordinator.toBase58()}, Your coordinator: ${coordinatorPDA.toBase58()}`,
          "CrunchOwnershipError",
          "CRUNCH_NOT_OWNED_BY_COORDINATOR",
          {
            crunchName,
            crunchAddress: crunchAddress.toBase58(),
            crunchOwner: crunch.coordinator.toBase58(),
            yourCoordinator: coordinatorPDA.toBase58(),
            signerWallet: signerWallet.toBase58(),
            suggestion:
              "Only the crunch owner can set emission config. Use a different crunch or sign with the correct coordinator wallet.",
          }
        );
        return this.handleError(customError);
      }
    } catch (error: any) {
      if (error.message?.includes("Account does not exist")) {
        const customError = this.createEnhancedError(
          `Crunch "${crunchName}" does not exist`,
          "CrunchNotFoundError",
          "CRUNCH_NOT_FOUND",
          {
            crunchName,
            crunchAddress: crunchAddress.toBase58(),
            suggestion:
              "Check the crunch name or create the crunch first using 'crunch-coordinator crunch create'",
          }
        );
        return this.handleError(customError);
      }
      throw error;
    }

    const toFrac64Percentage = (value: string) => {
      const numeric = parseFloat(value);
      if (isNaN(numeric) || numeric < 0 || numeric > 100) {
        throw new Error(
          `Invalid percentage "${value}". Provide a value between 0 and 100.`
        );
      }
      // Convert percentage to FRAC_64 format: percentage * 1_000_000_000 / 100
      return new BN(Math.round((numeric * 1_000_000_000) / 100));
    };

    const cruncherPctFrac64 = toFrac64Percentage(cruncherPct);
    const dataproviderPctFrac64 = toFrac64Percentage(dataproviderPct);
    const computeProviderPctFrac64 = toFrac64Percentage(computeProviderPct);

    // Validate that percentages sum to 100%
    const totalPct = parseFloat(cruncherPct) + parseFloat(dataproviderPct) + parseFloat(computeProviderPct);
    if (Math.abs(totalPct - 100) > 0.01) {
      throw new Error(
        `Percentages must sum to 100%. Current sum: ${totalPct.toFixed(2)}%`
      );
    }

    try {
      await this.executeOrProposeInstructions(async () => {
        const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
        const poolDataAddress = config.coordinatorPoolData;

        const instruction = await this.coordinatorPoolProgram.methods
          .setCrunchFundConfig(
            cruncherPctFrac64,
            dataproviderPctFrac64,
            computeProviderPctFrac64
          )
          .accountsPartial({
            coordinator: this.getSigner(),
            crunch: crunchAddress,
            poolData: poolDataAddress,
          })
          .instruction();

        return [instruction];
      }, `Set crunch fund config for "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.success("Crunch fund config updated successfully", {
          crunchName,
          crunchAddress: crunchAddress.toBase58(),
          percentages: {
            cruncher: `${cruncherPct}%`,
            dataprovider: `${dataproviderPct}%`,
            computeProvider: `${computeProviderPct}%`,
          }
        });
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}
