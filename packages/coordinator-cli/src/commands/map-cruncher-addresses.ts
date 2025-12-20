import chalk from "chalk";
import { EnhancedBaseCommand } from "@crunchdao/shared-cli";
import { COORDINATOR_POOL_CONFIG, getCoordinatorAddress } from "@crunchdao/sdk";
import { PublicKey, SystemProgram, TransactionInstruction } from "@solana/web3.js";

const ADDRESS_INDEX_MAP_ITEM_SEED = "address_index_map_item";
const CRUNCHER_SEED = "cruncher";
const CHECKPOINT_CLAIM_RECORD_SEED = "payout_checkpoint_claim_record";

export class MapCruncherAddressesCommand extends EnhancedBaseCommand {
  async execute(crunchAddress: string, walletAddresses: string[]): Promise<void> {
    if (!walletAddresses || walletAddresses.length === 0) {
      this.handleError(
        this.createEnhancedError(
          "Provide at least one cruncher wallet to map.",
          "MissingWalletsError",
          "NO_WALLETS_PROVIDED",
          {
            suggestion: "Pass one or more wallet addresses after the crunch address.",
          }
        )
      );
    }

    const crunchPubkey = new PublicKey(crunchAddress);
    const coordinatorAuthority = this.getSigner();
    const coordinatorPda = getCoordinatorAddress(coordinatorAuthority);

    const poolConfigPda = PublicKey.findProgramAddressSync(
      [Buffer.from(COORDINATOR_POOL_CONFIG)],
      this.coordinatorPoolProgram.programId
    )[0];

    let poolConfig;
    try {
      poolConfig = await this.coordinatorPoolProgram.account.coordinatorPoolConfig.fetch(
        poolConfigPda
      );
    } catch (error) {
      const customError = this.createEnhancedError(
        `Coordinator pool not initialized. Account ${poolConfigPda.toBase58()} missing.`,
        "CoordinatorPoolNotInitializedError",
        "COORDINATOR_POOL_NOT_INITIALIZED",
        {
          poolConfig: poolConfigPda.toBase58(),
          suggestion: "Initialize the coordinator pool before mapping cruncher addresses.",
        },
        error
      );
      this.handleError(customError);
    }

    const instructions: TransactionInstruction[] = [];

    for (const wallet of walletAddresses) {
      const cruncherWallet = new PublicKey(wallet);
      const [cruncherPda] = PublicKey.findProgramAddressSync(
        [Buffer.from(CRUNCHER_SEED), cruncherWallet.toBuffer()],
        this.coordinatorProgram.programId
      );
      const [claimRecordPda] = PublicKey.findProgramAddressSync(
        [
          Buffer.from(CHECKPOINT_CLAIM_RECORD_SEED),
          crunchPubkey.toBuffer(),
          cruncherPda.toBuffer(),
        ],
        this.coordinatorProgram.programId
      );

      let claimRecord;
      try {
        claimRecord = await this.coordinatorProgram.account.checkpointClaimRecord.fetch(
          claimRecordPda
        );
      } catch (error) {
        const customError = this.createEnhancedError(
          `Checkpoint claim record for wallet ${wallet} not found. Make sure the cruncher is registered for this crunch.`,
          "ClaimRecordMissingError",
          "CLAIM_RECORD_MISSING",
          { wallet, crunch: crunchAddress },
          error
        );
        this.handleError(customError);
      }

      const [addressIndexMapItem] = PublicKey.findProgramAddressSync(
        [Buffer.from(ADDRESS_INDEX_MAP_ITEM_SEED), cruncherWallet.toBuffer()],
        this.coordinatorPoolProgram.programId
      );

      console.log(
        chalk.gray(
          `Mapping ${wallet.slice(0, 8)}... -> index ${claimRecord.cruncherIndex.toString()}`
        )
      );

      const ix = await this.coordinatorPoolProgram.methods
        .mapAddressToNextIndex(cruncherWallet)
        .accounts({
          payer: coordinatorAuthority,
          crunch: crunchPubkey,
          payoutClaimRecord: claimRecordPda,
          coordinator: coordinatorPda,
          poolConfig: poolConfigPda,
          addressIndexMap: poolConfig.addressIndexMap,
          addressIndexMapItem,
          systemProgram: SystemProgram.programId,
        })
        .instruction();

      instructions.push(ix);
    }

    await this.executeOrProposeInstructions(
      async () => instructions,
      `Map ${walletAddresses.length} cruncher wallet${walletAddresses.length === 1 ? "" : "s"}`
    );

    this.displayActionComplete(
      `Mapped ${walletAddresses.length} cruncher wallet${walletAddresses.length === 1 ? "" : "s"}`,
      this.isMultisigMode()
    );
  }
}
