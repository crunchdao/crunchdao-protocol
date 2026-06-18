import { Connection, Keypair, PublicKey, Transaction, TransactionSignature } from "@solana/web3.js";
import * as anchor from "@coral-xyz/anchor";
import { Coordinator, CoordinatorIDL } from "@crunchdao/programs";
import { AnchorProvider, Program } from "@coral-xyz/anchor";
import {
  CrunchData,
  CrunchService,
  CrunchServiceWithContext,
  PreparedPrize,
  StartCrunchOptions,
} from "../services/crunch";
import { CrunchAccountServiceWithContext } from "../services/crunch-account";
import { Prize } from "../types";

export class CrunchDirectExecutionWrapper {
  public static createForKeypair(keypair: Keypair, connection?: Connection) {
    const wallet = new anchor.Wallet(keypair);
    const provider = new AnchorProvider(
      connection || anchor.AnchorProvider.env().connection,
      wallet
    );

    const coordinatorProgram = new Program(
      CoordinatorIDL as Coordinator,
      provider
    ) as unknown as Program<Coordinator>;

    const crunchService = CrunchServiceWithContext({
      program: coordinatorProgram,
    });

    return new CrunchDirectExecutionWrapper(crunchService);
  }

  private crunchService: CrunchService;
  private provider: AnchorProvider;

  private constructor(crunchService: CrunchService) {
    this.crunchService = crunchService;
    this.provider = crunchService.getProgram().provider as AnchorProvider;
  }

  public getProgram() {
    return this.crunchService.getProgram();
  }

  public async startCrunch(
    crunchName: string,
    startCrunchOptions?: StartCrunchOptions
  ): Promise<TransactionSignature> {
    const { instructions, partialSigners } = await this.crunchService.startCrunchInstruction(
      crunchName,
      this.provider.wallet.publicKey,
      startCrunchOptions
    );

    const tx = new Transaction().add(...instructions);
    if (partialSigners && partialSigners.length > 0) {
      const connection = this.provider.connection;
      const blockhash = await connection.getLatestBlockhash();
      tx.recentBlockhash = blockhash.blockhash;
      tx.feePayer = (this.provider as AnchorProvider).wallet.publicKey;
      tx.partialSign(...partialSigners);
    }
    return await this.provider.sendAndConfirm(tx);
  }

  public async createCrunch(crunchData: CrunchData) {
    const instruction = await this.crunchService.createCrunchInstruction(
      crunchData,
      this.provider.wallet.publicKey
    );
    const tx = new Transaction().add(instruction);
    return await this.provider.sendAndConfirm(tx);
  }

  public async depositRewardUsdc(crunchName: string, deposit_amount: number) {
    const crunchAccountService = CrunchAccountServiceWithContext({
      program: this.crunchService.getProgram(),
    });
    const instruction = await this.crunchService.depositRewardUsdcInstruction(
      crunchAccountService.getCrunchAddress(crunchName),
      deposit_amount,
      this.provider.wallet.publicKey
    );
    const tx = new Transaction().add(instruction);
    return await this.provider.sendAndConfirm(tx);
  }

  public async checkpointPreparePrizes(crunchName: string, prizes: Prize[]) {
    return await this.crunchService.checkpointPreparePrizes(crunchName, prizes);
  }

  public async checkpointCreate(crunchName: string, preparedPrizes: PreparedPrize[]) {
    const instructions = await this.crunchService.checkpointCreate(crunchName, preparedPrizes);
    // Execute the checkpoint creation instructions
    const signatures = [];
    for (const instruction of instructions) {
      const tx = new Transaction().add(instruction);
      const signature = await this.provider.sendAndConfirm(tx);
      signatures.push(signature);
    }
    return signatures;
  }

  public async endCrunch(crunchName: string) {
    const instructions = await this.crunchService.endCrunchInstructions(
      crunchName,
      this.provider.wallet.publicKey
    );
    const tx = new Transaction().add(...instructions);
    return await this.provider.sendAndConfirm(tx);
  }

  public async drainUsdcFromCrunch(crunchName: string) {
    const instruction = await this.crunchService.drainUsdcFromCrunchInstruction(
      crunchName,
      this.provider.wallet.publicKey
    );
    const tx = new Transaction().add(instruction);
    return await this.provider.sendAndConfirm(tx);
  }

  public async payoutMargin(crunchName: string) {
    return await this.crunchService.payoutMargin(crunchName);
  }

  public async createTokenAccounts(crunchers: Set<PublicKey>) {
    return await this.crunchService.createTokenAccounts(crunchers);
  }

  public async rescueFunds(crunchName: string, closeStrayAccount: boolean) {
    const instruction = await this.crunchService.rescueFunds(
      crunchName,
      closeStrayAccount,
      this.provider.wallet.publicKey
    );
    const tx = new Transaction().add(instruction);
    return await this.provider.sendAndConfirm(tx);
  }
}
