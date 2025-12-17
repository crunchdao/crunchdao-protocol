import { BN } from "@coral-xyz/anchor";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";
import {
  CrunchAccountServiceWithContext,
  getCoordinatorAddress,
  getCoordinatorPoolConfig,
} from "@crunchdao/sdk";

export class SetCrunchEmissionConfigCommand extends EnhancedBaseCommand {
  async execute(
    crunchName: string,
    cruncherEmissionAmount: string,
    dataproviderEmissionAmount: string,
    computeProviderEmissionAmount: string
  ): Promise<void> {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
    });

    // Get the crunch address
    const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);

    // Validate that the crunch belongs to the coordinator
    try {
      const crunch = await crunchAccountService.getCrunch(crunchAddress);
      const signerWallet = this.getSigner();

      // Derive the coordinator PDA from the signer's wallet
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
      // If the crunch doesn't exist, provide a helpful error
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

    // Parse emission amounts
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
        // Get the pool data address from coordinator pool config
        const config = await getCoordinatorPoolConfig(this.coordinatorPoolProgram);
        const poolDataAddress = config.coordinatorPoolData;

        const instruction = await this.coordinatorPoolProgram.methods
          .setCrunchEmissionConfig(cruncherAmount, dataproviderAmount, computeProviderAmount)
          .accountsPartial({
            coordinator: this.getSigner(),
            poolData: poolDataAddress,
            crunch: crunchAddress,
          })
          .instruction();

        return [instruction];
      }, `Set crunch emission config for "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.success("Crunch emission config updated successfully", {
          crunchName,
          crunchAddress: crunchAddress.toBase58(),
          cruncherEmissionAmount: cruncherEmissionAmount,
          dataproviderEmissionAmount: dataproviderEmissionAmount,
          computeProviderEmissionAmount: computeProviderEmissionAmount,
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
