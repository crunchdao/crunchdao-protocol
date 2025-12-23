import { PublicKey } from "@solana/web3.js";
import { BaseCommand } from "@crunchdao/shared-cli";
import { CruncherServiceWithContext, CrunchAccountServiceWithContext } from "@crunchdao/sdk";
import { log } from "@crunchdao/sdk";

export class CruncherCommand extends BaseCommand {
  private getCruncherService() {
    const getPriorityFee = async () => 0;
    return CruncherServiceWithContext({
      program: this.coordinatorProgram,
      getPriorityFee: getPriorityFee,
    });
  }

  private getCrunchAccountService() {
    return CrunchAccountServiceWithContext({
      program: this.coordinatorProgram,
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
      const crunchAddress = this.getCrunchAccountService().getCrunchAddress(crunchName);
      const tx = await cruncherService.registerCruncher(crunchAddress, cruncherName);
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

  async get(walletAddress?: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();
      const address = walletAddress ? walletAddress : this.provider.wallet.publicKey.toBase58();

      const cruncher = await crunchAccountService.getCruncher(new PublicKey(address));

      console.log(JSON.stringify(cruncher, null, 2));
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof (error as { message: string }).message === "string" &&
        (error as { message: string }).message.includes("Account does not exist")
      ) {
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
      if (
        typeof error === "object" &&
        error !== null &&
        "message" in error &&
        typeof (error as { message: string }).message === "string" &&
        (error as { message: string }).message.includes("Account does not exist")
      ) {
        this.handleError(error, 2);
      } else {
        this.handleError(error);
      }
    }
  }
}
