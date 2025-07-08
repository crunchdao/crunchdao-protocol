import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "../../../../shared/index";
import { CruncherServiceWithContext } from "../../../../../lib/services/cruncher.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { signRemotePayer } from "../../../../../tests/spec.utils";
import log from "../../../../../lib/utils/logging";

export class CruncherCommand extends BaseCommand {
  private getCruncherService() {
    const getPriorityFee = async () => 0;
    return CruncherServiceWithContext({
      program: this.program,
      CRUNCH_FEE_RELAYER_WALLET: new PublicKey("4xnqERu669swTYSTn37XU5ou44Bn9B8HrKXt2XfjcDvj"),
      remoteSigner: signRemotePayer,
      getPriorityFee: getPriorityFee,
    });
  }

  private getCrunchAccountService() {
    return CrunchAccountServiceWithContext({
      program: this.program,
    });
  }

  async create(name: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const tx = await cruncherService.createCruncher(name);
      log.info("Created cruncher", tx);
    } catch (error) {
      log.error("Error creating cruncher:", error);
    }
  }

  async register(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const tx = await cruncherService.registerCruncher(crunchName, "default-cruncher");
      log.info("Registered cruncher", tx);
    } catch (error) {
      log.error("Error registering cruncher:", error);
    }
  }

  async getAddress(walletAddress: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();
      const cruncherAddress = crunchAccountService.getCruncherAddress(new PublicKey(walletAddress));
      log.info("Cruncher address", cruncherAddress.toBase58());
      
      const cruncher = await crunchAccountService.getCruncher(new PublicKey(walletAddress));
      log.info("Cruncher", cruncher.account.name);
    } catch (error) {
      log.error("Error getting cruncher address:", error);
    }
  }

  async getClaimableCheckpoints(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const checkpoints = await cruncherService.getClaimableCheckpoints(crunchName);
      console.log(JSON.stringify(checkpoints, null, 2));
    } catch (error) {
      log.error("Error getting claimable checkpoints:", error);
    }
  }

  async claimCheckpoints(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const checkpoints = await cruncherService.claimCheckpoints(crunchName);
      console.log(JSON.stringify(checkpoints, null, 2));
    } catch (error) {
      log.error("Error claiming checkpoints:", error);
    }
  }

  async get(crunchName: string, cruncherName: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();
      
      const cruncherAddress = crunchAccountService.getCruncherAddress(new PublicKey(cruncherName));
      const cruncher = await crunchAccountService.getCruncher(cruncherAddress);
      
      console.log(JSON.stringify(cruncher, null, 2));
    } catch (error) {
      log.error("Error getting cruncher:", error);
    }
  }

  async list(crunchName: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();
      
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunch = await crunchAccountService.getCrunch(crunchAddress);
      
      // log.info("Total crunchers:", crunch.cruncherCount);
      console.log(JSON.stringify(crunch, null, 2));
    } catch (error) {
      log.error("Error listing crunchers:", error);
    }
  }
}