import { PublicKey } from "@solana/web3.js";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";
import { CrunchAccountServiceWithContext } from "@crunchdao/sdk";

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
      const signerPublicKey = this.getSigner();

      if (!crunch.coordinator.equals(signerPublicKey)) {
        const customError = this.createEnhancedError(
          `Crunch "${crunchName}" does not belong to coordinator ${signerPublicKey.toBase58()}. Crunch owner: ${crunch.coordinator.toBase58()}`,
          "CrunchOwnershipError",
          "CRUNCH_NOT_OWNED_BY_COORDINATOR",
          {
            crunchName,
            crunchAddress: crunchAddress.toBase58(),
            crunchOwner: crunch.coordinator.toBase58(),
            coordinator: signerPublicKey.toBase58(),
            suggestion:
              "Only the crunch owner can set emission config. Use a different crunch or sign with the correct coordinator wallet.",
          }
        );
        return this.handleError(customError);
      }
    } catch (error) {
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
    const cruncherAmount = BigInt(cruncherEmissionAmount);
    const dataproviderAmount = BigInt(dataproviderEmissionAmount);
    const computeProviderAmount = BigInt(computeProviderEmissionAmount);

    try {
      await this.executeOrProposeInstructions(async () => {
        const [poolDataPDA] = PublicKey.findProgramAddressSync(
          [Buffer.from("coordinator_pool_data")],
          this.coordinatorPoolProgram.programId
        );

        const instruction = await this.coordinatorPoolProgram.methods
          .setCoordinatorCrunchEmissionConfig(
            crunchAddress,
            cruncherAmount,
            dataproviderAmount,
            computeProviderAmount
          )
          .accountsPartial({
            coordinator: this.getSigner(),
            poolData: poolDataPDA,
          })
          .instruction();

        return [instruction];
      }, `Set crunch emission config for "${crunchName}"`);

      if (!this.isMultisigMode()) {
        this.success("Crunch emission config updated successfully", {
          crunchName,
          crunchAddress: crunchAddress.toBase58(),
          cruncherEmissionAmount: cruncherAmount.toString(),
          dataproviderEmissionAmount: dataproviderAmount.toString(),
          computeProviderEmissionAmount: computeProviderAmount.toString(),
        });
      }
    } catch (error) {
      this.handleTransactionError(error, crunchName);
    }
  }
}
