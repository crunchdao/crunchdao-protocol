import { PublicKey } from "@solana/web3.js";
import * as anchor from "@coral-xyz/anchor";
import { BaseCommand } from "../../../../shared/index";
import { CruncherServiceWithContext } from "../../../../../lib/services/cruncher.service";
import { CrunchAccountServiceWithContext } from "../../../../../lib/services/crunch.account.service";
import { DesiredState, HardwareType } from "../../../../../lib/services/crunch.service";
import { signModel } from "../../../../../lib/services/model.sign";
import { loadKeypair } from "../../../../../app/utils/keys";
import log from "../../../../../lib/utils/logging";

export class ModelCommand extends BaseCommand {
  private async getCruncherService() {
    const getPriorityFee = async () => 0;
    const feePayerPublicKey = await this.getFeePayerPublicKey();
    return CruncherServiceWithContext({
      program: this.program,
      CRUNCH_FEE_RELAYER_WALLET: feePayerPublicKey,
      remoteSigner: this.remoteSigner,
      getPriorityFee: getPriorityFee,
    });
  }

  private getCrunchAccountService() {
    return CrunchAccountServiceWithContext({
      program: this.program,
    });
  }

  async add(
    crunchName: string,
    modelId: string,
    submissionId: string,
    resourceId: string,
    hardwareType: string,
    desiredState: string,
    skipSignature: boolean = false
  ): Promise<void> {
    try {
      const anchorWallet = this.provider.wallet as anchor.Wallet;
      const crunchAccountService = this.getCrunchAccountService();
      const cruncherService = await this.getCruncherService();

      const currentTimestampSeconds = Math.floor(Date.now() / 1000);
      const cruncherAddress = crunchAccountService.getCruncherAddress(anchorWallet.publicKey);

      let signature = "";
      if (!skipSignature) {
        signature = await signModel(
          loadKeypair("./accounts/api-data-signer-keypair.json"),
          cruncherAddress,
          submissionId,
          resourceId,
          currentTimestampSeconds
        );
      }

      const tx = await cruncherService.addModel(crunchName, modelId, signature, {
        submissionId,
        resourceId,
        hardwareType: hardwareType as HardwareType,
        desiredState: desiredState as DesiredState,
      });

      log.info("Added model", tx);
    } catch (error) {
      this.handleError(error);
    }
  }

  async update(
    crunchName: string,
    modelId: string,
    updateData: string,
    skipSignature: boolean = false
  ): Promise<void> {
    try {
      const anchorWallet = this.provider.wallet as anchor.Wallet;
      const crunchAccountService = this.getCrunchAccountService();
      const cruncherService = await this.getCruncherService();

      const argsToUpdate = JSON.parse(updateData);
      const cruncherAddress = crunchAccountService.getCruncherAddress(anchorWallet.publicKey);
      const currentTimestampSeconds = Math.floor(Date.now() / 1000);

      let signature = "";
      if (!skipSignature) {
        signature = await signModel(
          loadKeypair("./accounts/api-data-signer-keypair.json"),
          cruncherAddress,
          argsToUpdate.submissionId ?? "",
          argsToUpdate.resourceId ?? "",
          currentTimestampSeconds
        );
      }

      const tx = await cruncherService.updateModel(crunchName, modelId, signature, {
        submissionId: argsToUpdate.submissionId ?? null,
        resourceId: argsToUpdate.resourceId ?? null,
        hardwareType: argsToUpdate.hardwareType as HardwareType,
        desiredState: argsToUpdate.desiredState as DesiredState,
      });

      log.info("Updated model", tx);
    } catch (error) {
      this.handleError(error);
    }
  }

  async get(modelId: string): Promise<void> {
    try {
      const anchorWallet = this.provider.wallet as anchor.Wallet;
      const crunchAccountService = this.getCrunchAccountService();

      const cruncher = await crunchAccountService.getCruncher(anchorWallet.publicKey);
      const model = await crunchAccountService.getModel(new PublicKey(cruncher.address), modelId);

      console.log(JSON.stringify(model, null, 2));
    } catch (error) {
      this.handleError(error);
    }
  }

  async getCrunchModels(crunchName: string): Promise<void> {
    try {
      const crunchAccountService = this.getCrunchAccountService();
      const crunchAddress = crunchAccountService.getCrunchAddress(crunchName);
      const crunchModels = await crunchAccountService.getCrunchModels(crunchAddress);

      log.info("Crunch models", crunchModels, crunchModels.account.models);
    } catch (error) {
      this.handleError(error);
    }
  }
}
