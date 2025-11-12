import { EnhancedBaseCommand } from "@crunchdao/shared-cli";
import { updateClaimExpirySecondsInstruction } from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";

export class UpdateClaimExpiryCommand extends EnhancedBaseCommand {
  async execute(expiry: string): Promise<void> {
    try {
      const expirySeconds = parseInt(expiry);

      // Convert seconds to human-readable format
      const days = Math.floor(expirySeconds / 86400);
      const hours = Math.floor((expirySeconds % 86400) / 3600);
      const readableTime =
        days > 0 ? `${days} days` : hours > 0 ? `${hours} hours` : `${expirySeconds} seconds`;

      this.displayAction("Updating claim expiry", `to ${readableTime} (${expirySeconds}s)`);

      // This instruction should be allowed to be executed directly or as a proposal in multisig mode
      await this.executeOrProposeInstructions(async () => {
        return [
          await updateClaimExpirySecondsInstruction(
            this.coordinatorProgram,
            expirySeconds,
            this.getSigner()
          ),
        ];
      }, `Update claim expiry to ${readableTime} (${expirySeconds}s)`);

      this.displayActionComplete("Claim expiry update", this.isMultisigMode());
    } catch (error) {
      log.error("❌ Error updating claim expiry:", error);
      this.handleError(error);
    }
  }
}
