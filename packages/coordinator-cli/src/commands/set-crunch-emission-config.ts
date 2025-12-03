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
