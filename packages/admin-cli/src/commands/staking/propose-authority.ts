import chalk from "chalk";
import { PublicKey } from "@solana/web3.js";
import { proposeStakingAdminAuthorityInstruction, log } from "@crunchdao/sdk";
import {
  BaseCommand,
  createTableWithoutBorders,
  formatAddressWithLink,
} from "@crunchdao/shared-cli";

export class ProposeStakingAuthorityCommand extends BaseCommand {
  async execute(proposedAuthority: string): Promise<void> {
    try {
      const proposedAuthorityKey = new PublicKey(proposedAuthority);
      const signer = this.getSigner();

      this.displayAction("Propose Staking Authority", proposedAuthorityKey.toBase58());

      await this.executeOrProposeInstructions(async () => {
        return [
          await proposeStakingAdminAuthorityInstruction(
            this.stakingProgram,
            proposedAuthorityKey,
            signer
          ),
        ];
      }, `Propose staking authority to ${proposedAuthorityKey.toBase58()}`);

      if (!this.isMultisigMode()) {
        console.log(chalk.green.bold("\n✅ Staking Authority Proposed Successfully\n"));

        const table = createTableWithoutBorders();
        table.push(
          [
            chalk.yellow("Proposed Authority:"),
            formatAddressWithLink(proposedAuthorityKey.toBase58(), this.network),
          ],
          [chalk.yellow("Current Signer:"), formatAddressWithLink(signer.toBase58(), this.network)]
        );
        console.log(table.toString());

        console.log(
          chalk.gray(
            "\nThe proposed authority must call 'accept-authority' to complete the transfer."
          )
        );
      } else {
        this.displayActionComplete("Propose staking authority", true);
      }
    } catch (error) {
      log.error("Error proposing staking authority:", error);
      this.handleError(error);
    }
  }
}
