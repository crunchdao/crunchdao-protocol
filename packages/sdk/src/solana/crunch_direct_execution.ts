import { Connection, Keypair, Transaction, TransactionSignature } from "@solana/web3.js";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import {
  CrunchService,
  CrunchServiceWithContext,
  PreparedPrize,
  StartCrunchOptions,
} from "../services/crunch";
import { CrunchAccountServiceWithContext } from "../services/crunch-account";
import { Prize } from "../types";

export class CrunchDirectExecutionWrapper {
  public static createForKeypair(crunchName: string, keypair: Keypair, connection?: Connection) {
    const wallet = new anchor.Wallet(keypair);
    const provider = new AnchorProvider(
      connection || anchor.AnchorProvider.env().connection,
      wallet,
      {
        skipPreflight: true,
      }
    );

    const coordinatorProgram = new Program(
      CoordinatorIDL as Coordinator,
      provider
    ) as unknown as Program<Coordinator>;

    const crunchService = CrunchServiceWithContext({
      program: coordinatorProgram,
    });

    return new CrunchDirectExecutionWrapper(crunchService, crunchName);
  }

  private crunchService: CrunchService;
  private crunchName: string;
  private provider: AnchorProvider;

  private constructor(crunchService: CrunchService, crunchName: string) {
    this.crunchService = crunchService;
    this.crunchName = crunchName;
    this.provider = crunchService.getProgram().provider as AnchorProvider;
  }

  public getProgram() {
    return this.crunchService.getProgram();
  }

  public async startCrunch(startCrunchOptions?: StartCrunchOptions): Promise<TransactionSignature> {
    const { instructions, partialSigners } = await this.crunchService.startCrunchInstruction(
      this.crunchName,
      this.provider.wallet.publicKey,
      startCrunchOptions
    );

    const tx = new Transaction().add(...instructions);
    if (partialSigners) {
      const connection = this.provider.connection;
      const blockhash = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash.blockhash;
      tx.feePayer = (this.provider as AnchorProvider).wallet.publicKey;
      tx.partialSign(...partialSigners);
    }
    return await this.provider.sendAndConfirm(tx);
  }

  public async createCrunch(payoutAmount: number, maxModelsPerCruncher: number) {
    const instruction = await this.crunchService.createCrunchInstruction(
      {
        name: this.crunchName,
        payoutAmount,
        maxModelsPerCruncher: maxModelsPerCruncher,
      },
      this.provider.wallet.publicKey
    );
    const tx = new Transaction().add(instruction);
    return await this.provider.sendAndConfirm(tx);
  }

  public async depositRewardUsdc(deposit_amount: number) {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.crunchService.getProgram(),
    });
    const instruction = await this.crunchService.depositRewardUsdcInstruction(
      crunchAccountService.getCrunchAddress(this.crunchName),
      deposit_amount,
      this.provider.wallet.publicKey
    );
    const tx = new Transaction().add(instruction);
    return await this.provider.sendAndConfirm(tx);
  }

  public async checkpointPreparePrizes(prizes: Prize[]) {
    return await this.crunchService.checkpointPreparePrizes(this.crunchName, prizes);
  }

  public async checkpointCreate(preparedPrizes: PreparedPrize[]) {
    const instructions = await this.crunchService.checkpointCreate(this.crunchName, preparedPrizes);
    // Execute the checkpoint creation instructions
    const signatures = [];
    for (const instruction of instructions) {
      const tx = new Transaction().add(instruction);
      const signature = await this.provider.sendAndConfirm(tx);
      signatures.push(signature);
    }
    return signatures;
  }
}
