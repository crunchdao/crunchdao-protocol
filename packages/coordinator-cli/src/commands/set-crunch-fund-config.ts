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
    cruncherEmissionAmount: string,
    dataproviderEmissionAmount: string,
    computeProviderEmissionAmount: string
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

    const toLamports = (value: string) => {
      const numeric = parseFloat(value);
      if (isNaN(numeric) || numeric < 0) {
        throw new Error(
          `Invalid emission amount "${value}". Provide a non-negative numeric value in CRNCH.`
        );
      }
      return new BN(Math.round(numeric * 1_000_000));
    };

    const cruncherAmount = toLamports(cruncherEmissionAmount);
    const dataproviderAmount = toLamports(dataproviderEmissionAmount);
    const computeProviderAmount = toLamports(computeProviderEmissionAmount);

    try {
      await this.executeOrProposeInstructions(async () => {
        const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
        const poolDataAddress = config.coordinatorPoolData;

        const instruction = await this.coordinatorPoolProgram.methods
          .setCrunchEmissionConfig(
            crunchAddress,
            cruncherAmount,
            dataproviderAmount,
            computeProviderAmount
          )
          .accountsPartial({
            coordinator: this.getSigner(),
            poolData: poolDataAddress,
          })
          .instruction();

        return [instruction];
      }, `Set crunch fund config for "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.success("Crunch fund config updated successfully", {
          crunchName,
          crunchAddress: crunchAddress.toBase58(),
          cruncherEmissionAmount,
          dataproviderEmissionAmount,
          computeProviderEmissionAmount,
          lamports: {
            cruncher: cruncherAmount.toString(),
            dataprovider: dataproviderAmount.toString(),
            computeProvider: computeProviderAmount.toString(),
          },
        });
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}
