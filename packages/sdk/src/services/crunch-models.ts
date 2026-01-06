import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";
import { ClientConfig } from "../utils/client";
import { Connection, PublicKey } from "@solana/web3.js";
import { AnchorWallet } from "@solana/wallet-adapter-react";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { CrunchAccountService, CrunchAccountServiceWithContext } from "./crunch-account";
import { CrunchModelsConfig } from "../types";

export enum ModelDesiredState {
  Stop = "stop",
  Start = "start",
}

export type Model = {
  modelKey: PublicKey;
  cruncherIndex: number;
  desiredState: ModelDesiredState;
};

export class CrunchModelsService {
  private connection: Connection;
  private wallet: AnchorWallet;
  private provider: AnchorProvider;
  private crunchAddress: PublicKey;
  private crunchAccountService: CrunchAccountService;
  private crunchModelsConfig: CrunchModelsConfig | null;

  constructor(crunchAddress: PublicKey, config: ClientConfig) {
    const { connection, wallet } = config;

    this.connection = connection;
    this.wallet = wallet;
    this.crunchAddress = crunchAddress;
    this.provider = new AnchorProvider(this.connection, this.wallet, {
      skipPreflight: true,
    });

    const coordinatorProgram = new Program(
      CoordinatorIDL as Coordinator,
      this.provider
    ) as unknown as Program<Coordinator>;

    this.crunchAccountService = CrunchAccountServiceWithContext({
      program: coordinatorProgram,
    });
    this.crunchModelsConfig = null;
  }

  async getCrunchModelsConfig() {
    if (this.crunchModelsConfig) {
      return this.crunchModelsConfig;
    }
    this.crunchModelsConfig = (
      await this.crunchAccountService.getCrunchModelsConfig(this.crunchAddress)
    ).account;
    return this.crunchModelsConfig;
  }

  async isZeroCopyModel(): Promise<boolean> {
    return (await this.getCrunchModelsConfig()).crunchModelsZerocopyAddress ? true : false;
  }

  public async getCrunchModels(): Promise<Model[]> {
    const crunchModelsConfig = await this.getCrunchModelsConfig();
    if (crunchModelsConfig.crunchModelsZerocopyAddress) {
      const crunchModelsZerocopy = await this.crunchAccountService.getCrunchModelsZeroCopy(
        crunchModelsConfig.crunchModelsZerocopyAddress
      );
      return crunchModelsZerocopy.models
        .filter((m) => m.modelKey.toBase58() != PublicKey.default.toBase58())
        .map((m) => ({
          modelKey: m.modelKey,
          cruncherIndex: m.cruncherIndex,
          desiredState: m.desiredState == 0 ? ModelDesiredState.Start : ModelDesiredState.Stop,
        }));
    } else {
      const crunchModels = await this.crunchAccountService.getCrunchModels(this.crunchAddress);
      return crunchModels.account.models.map((m) => ({
        modelKey: m.modelKey,
        cruncherIndex: m.cruncherIndex,
        desiredState:
          m.desiredState.start !== undefined ? ModelDesiredState.Start : ModelDesiredState.Stop,
      }));
    }
  }
}
