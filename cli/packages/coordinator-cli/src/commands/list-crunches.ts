import { PublicKey } from "@solana/web3.js";
import { getCrunchesForCoordinatorWallet } from "../../../../../lib/services/coordinator.service";
import log from "../../../../../lib/utils/logging";
import { formatAddressWithLink } from "../../../../shared/utils";
import { BaseCommand } from "../../../../shared/index";

export class ListCrunchesCommand extends BaseCommand {
  async execute(ownerWallet?: string): Promise<void> {
    try {
      const walletAddress = ownerWallet ? new PublicKey(ownerWallet) : this.provider.wallet.publicKey;
      log.info(`Fetching crunches for coordinator wallet: ${walletAddress.toBase58()}`);
      
      const crunches = await getCrunchesForCoordinatorWallet(this.program, walletAddress);
      
      const crunchList = crunches.map((crunch) => ({
        name: crunch.name,
        state: Object.keys(crunch.state)[0],
        payoutAmount: crunch.payoutAmount?.toString() || "0",
        maxModels: crunch.maxModelsPerCruncher,
        coordinator: formatAddressWithLink(crunch.coordinator.toBase58(), this.network)
      }));

      if (crunchList.length === 0) {
        log.info("No crunches found for this coordinator");
      } else {
        log.info(`Found ${crunchList.length} crunch(es) for coordinator: ${walletAddress.toBase58()}`);
        
        // Display as a table
        console.table(crunchList);
      }
    } catch (error) {
      log.error("Error fetching crunches:", error);
      this.handleError(error);
    }
  }
}