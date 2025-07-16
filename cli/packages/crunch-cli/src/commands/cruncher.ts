import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "../../../../shared/index";
import { CruncherServiceWithContext } from "../../../../../lib/services/cruncher.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import log from "../../../../../lib/utils/logging";

export class CruncherCommand extends BaseCommand {
  private getCruncherService() {
    const getPriorityFee = async () => 0;
    return CruncherServiceWithContext({
      program: this.program,
      CRUNCH_FEE_RELAYER_WALLET: this.cruncherFeePayerPublicKey,
      remoteSigner: this.createSignRemotePayer(),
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
      this.handleError(error);
    }
  }

  async register(crunchName: string, cruncherName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const tx = await cruncherService.registerCruncher(crunchName, cruncherName);
      log.info("Registered cruncher", tx);
    } catch (error) {
      this.handleError(error);
    }
  }

  async getAddress(walletAddress: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();
      const cruncherAddress = crunchAccountService.getCruncherAddress(new PublicKey(walletAddress));
      console.log(cruncherAddress.toBase58());
    } catch (error) {
      this.handleError(error);
    }
  }

  async get(walletAddress: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();

      const cruncher = await crunchAccountService.getCruncher(new PublicKey(walletAddress));

      console.log(JSON.stringify(cruncher, null, 2));
    } catch (error) {
      if (error.message.includes("Account does not exist")) {
        this.handleError(error, 2);
      } else {
        this.handleError(error);
      }
    }
  }

  async getClaimableCheckpoints(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const checkpoints = await cruncherService.getClaimableCheckpoints(crunchName);
      console.log(JSON.stringify(checkpoints, null, 2));
    } catch (error) {
      this.handleError(error);
    }
  }

  async claimCheckpoints(crunchName: string): Promise<void> {
    try {
      const cruncherService = this.getCruncherService();
      const checkpoints = await cruncherService.claimCheckpoints(crunchName);
      console.log(JSON.stringify(checkpoints, null, 2));
    } catch (error) {
      this.handleError(error);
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
      this.handleError(error);
    }
  }

  async getClaimRecord(crunchName: string, cruncherWalletAddress: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const cruncherAddress = crunchAccountService.getCruncherAddress(
        new PublicKey(cruncherWalletAddress)
      );
      const claimRecord = await crunchAccountService.getPayoutClaimRecordForCruncher(
        crunchAddress,
        cruncherAddress
      );
      console.log(JSON.stringify(claimRecord, null, 2));
    } catch (error) {
      if (error.message.includes("Account does not exist")) {
        this.handleError(error, 2);
      } else {
        this.handleError(error);
      }
    }
  }
}
