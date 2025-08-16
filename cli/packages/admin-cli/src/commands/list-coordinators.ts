import { getAllCoordinators } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { BaseCommand } from "../../../../shared/commands/base-command";

// Helper function to shorten pubkeys for display
function shortenPubkey(pubkey: string, startChars: number = 4, endChars: number = 4): string {
  if (pubkey.length <= startChars + endChars + 3) {
    return pubkey;
  }
  return `${pubkey.slice(0, startChars)}...${pubkey.slice(-endChars)}`;
}

export class ListCoordinatorsCommand extends BaseCommand {
  async execute(): Promise<void> {
    try {
      log.info("Fetching all coordinators...");
      const coordinators = await getAllCoordinators(this.program);
      
      const coordinatorList = coordinators.map((coord) => {
        // The coord object has { publicKey, account } structure from anchor
        const coordinatorAccountPubkey = coord.publicKey.toBase58();
        const coordinatorData = coord.account;
        
        return {
          name: coordinatorData.name,
          authority: shortenPubkey(coordinatorData.owner.toBase58()),
          coordinator: shortenPubkey(coordinatorAccountPubkey),
          state: Object.keys(coordinatorData.state)[0]
        };
      });

      if (coordinatorList.length === 0) {
        log.info("No coordinators found");
        this.output({ coordinators: [] });
      } else {
        log.info(`Found ${coordinatorList.length} coordinator(s)`);
        
        // Display as a table
        console.table(coordinatorList);
      }
    } catch (error) {
      log.error("Error fetching coordinators:", error);
      this.handleError(error);
    }
  }
}