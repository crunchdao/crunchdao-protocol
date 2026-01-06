import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";
import { ClientConfig, Network } from "../utils/client";
import { Connection, PublicKey } from "@solana/web3.js";
import { AnchorWallet } from "@solana/wallet-adapter-react";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import { CrunchAccountService, CrunchAccountServiceWithContext } from "./crunch-account";
import { CrunchModelsConfig } from "../types";

export class CrunchModels {
  private connection: Connection;
  private wallet: AnchorWallet;
  private provider: AnchorProvider;
  private crunchAddress: PublicKey;
  private network: Network;
  private coordinatorProgram: Program<Coordinator>;
  private crunchAccountService: CrunchAccountService;
  private crunchModelsConfig: CrunchModelsConfig;

  constructor(crunchAddress: PublicKey, config: ClientConfig) {
    const { connection, network, wallet } = config;

    this.connection = connection;
    this.wallet = wallet;
    this.network = network || "localnet";
    this.crunchAddress = crunchAddress;
    this.provider = new AnchorProvider(this.connection, this.wallet, {
      skipPreflight: true,
    });

    const coordinatorProgram = new Program(
      CoordinatorIDL as Coordinator,
      this.provider
    ) as unknown as Program<Coordinator>;

    const crunchAccountService = CrunchAccountServiceWithContext({
      program: coordinatorProgram,
    });
    this.crunchModelsConfig = await crunchAccountService.getCrunchModelsConfig(crunchAddress);
  }

  public async getCrunchModels() {}
}
