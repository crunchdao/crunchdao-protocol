import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { DecodedAccount } from './decode.service';
import { CruncherRegistrationService } from './cruncher-registration.service';

// Import entities
import { CoordinatorEntity, CoordinatorState } from '../../database/entities/coordinator.entity';
import { CruncherEntity } from '../../database/entities/cruncher.entity';
import { CrunchEntity, CrunchState } from '../../database/entities/crunch.entity';
import { ModelEntity, HardwareType, ModelHost } from '../../database/entities/model.entity';
import { CheckpointEntity, CheckpointStatus } from '../../database/entities/checkpoint.entity';
import { CheckpointPrizeEntity } from '../../database/entities/checkpoint-prize.entity';
import { EventEntity } from '../../database/entities/event.entity';

/**
 * StorageService - Handles database operations for decoded accounts
 * Maps decoded account data to TypeORM entities and performs upserts with blocktime checking
 */
@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);

  constructor(
    private dataSource: DataSource,
    private cruncherRegistrationService: CruncherRegistrationService,
    @InjectRepository(CoordinatorEntity)
    private coordinatorRepo: Repository<CoordinatorEntity>,
    @InjectRepository(CruncherEntity)
    private cruncherRepo: Repository<CruncherEntity>,
    @InjectRepository(CrunchEntity)
    private crunchRepo: Repository<CrunchEntity>,
    @InjectRepository(ModelEntity)
    private modelRepo: Repository<ModelEntity>,
    @InjectRepository(CheckpointEntity)
    private checkpointRepo: Repository<CheckpointEntity>,
    @InjectRepository(CheckpointPrizeEntity)
    private checkpointPrizeRepo: Repository<CheckpointPrizeEntity>,
    @InjectRepository(EventEntity)
    private eventRepo: Repository<EventEntity>,
  ) {}

  /**
   * Store a single decoded account with blocktime checking
   */
  async store(decodedAccount: DecodedAccount): Promise<void> {
    const { accountType, address, data, raw } = decodedAccount;

    // Handle blocktime: rentEpoch can be u64::MAX when account is rent-exempt
    // PostgreSQL bigint max is 2^63-1 (9223372036854775807)
    // Rust u64::MAX is 2^64-1 (18446744073709551615)
    let blocktime: string | null = null;
    if (raw.rentEpoch) {
      const rentEpoch = BigInt(raw.rentEpoch);
      const PG_BIGINT_MAX = BigInt('9223372036854775807');
      if (rentEpoch <= PG_BIGINT_MAX) {
        blocktime = rentEpoch.toString();
      }
      // else: value too large (likely u64::MAX), treat as NULL
    }

    try {
      switch (accountType) {
        case 'Coordinator':
          await this.storeCoordinator(address, data, blocktime);
          break;
        case 'Cruncher':
          await this.storeCruncher(address, data, blocktime);
          break;
        case 'Crunch':
          await this.storeCrunch(address, data, blocktime);
          break;
        case 'Model':
          await this.storeModel(address, data, blocktime);
          break;
        case 'Checkpoint':
          await this.storeCheckpoint(address, data, blocktime);
          break;
        case 'CrunchModels':
          await this.storeCrunchModels(address, data, blocktime);
          break;
        case 'CheckpointPrize':
          // CheckpointPrize is nested in Checkpoint.prizes[], not a separate account
          // Should not be encountered as a top-level account type
          this.logger.warn(`Unexpected CheckpointPrize as top-level account at ${address}`);
          break;
        case 'CrunchRegistrationState':
        case 'SmpHotkey':
        case 'CheckpointClaimRecord': // Tracks last claimed checkpoint per cruncher - not needed in our schema
        case 'CoordinatorConfig':
        case 'CrunchModelsConfig':
        case 'CrunchModelsZeroCopy':
          // Account types not in our indexing scope (not in diagram/schema)
          this.logger.debug(`Skipping account type: ${accountType} for address ${address}`);
          break;
        default:
          this.logger.warn(`Unknown account type: ${accountType} for address ${address}`);
      }
    } catch (error) {
      this.logger.error(`Error storing account ${address} (type: ${accountType}):`, error);
      throw error;
    }
  }

  /**
   * Store multiple decoded accounts
   */
  async storeAll(decodedAccounts: DecodedAccount[]): Promise<{
    stored: number;
    failed: number;
  }> {
    let stored = 0;
    let failed = 0;

    const byType = this.groupByAccountType(decodedAccounts);

    for (const [accountType, accounts] of Object.entries(byType)) {
      this.logger.log(`Storing ${accounts.length} ${accountType} accounts...`);

      for (const account of accounts) {
        try {
          await this.store(account);
          stored++;
        } catch (error) {
          this.logger.error(`Failed to store ${account.address}:`, error);
          failed++;
        }
      }
    }

    this.logger.log(`Storage complete: ${stored} stored, ${failed} failed`);
    return { stored, failed };
  }

  /**
   * Helper: Atomic upsert with blocktime checking
   * Prevents race conditions and ensures newer data doesn't get overwritten by older data
   */
  private async atomicUpsert(
    table: string,
    columns: string[],
    values: any[],
    conflictColumn: string | string[] = 'address',
    useBlocktimeCheck: boolean = true,
  ): Promise<void> {
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    const conflictColumns = Array.isArray(conflictColumn) ? conflictColumn.join(', ') : conflictColumn;
    const updateClauses = columns
      .filter((col) => {
        const conflictCols = Array.isArray(conflictColumn) ? conflictColumn : [conflictColumn];
        return !conflictCols.includes(col) && col !== 'created_at' && col !== 'updated_at';
      })
      .map((col) => `${col} = EXCLUDED.${col}`)
      .join(',\n        ');

    const whereClause = useBlocktimeCheck
      ? `WHERE ${table}.blocktime IS NULL OR EXCLUDED.blocktime IS NULL OR EXCLUDED.blocktime > ${table}.blocktime`
      : '';

    await this.dataSource.query(
      `
      INSERT INTO ${table} (${columns.join(', ')}, created_at, updated_at)
      VALUES (${placeholders}, NOW(), NOW())
      ON CONFLICT (${conflictColumns})
      DO UPDATE SET
        ${updateClauses},
        updated_at = NOW()
      ${whereClause}
      `,
      values,
    );
  }

  /**
   * Store Coordinator account with atomic blocktime checking
   * Uses raw SQL for atomic upsert to prevent race conditions
   */
  private async storeCoordinator(address: string, data: any, blocktime: string | null): Promise<void> {
    const coordinatorState = this.mapCoordinatorState(data.state);
    const name = data.name || 'Unknown';

    await this.atomicUpsert(
      'coordinator',
      ['address', 'coordinator_state', 'name', 'blocktime'],
      [address, coordinatorState, name, blocktime],
    );
  }

  /**
   * Store Cruncher account with atomic blocktime checking
   * Uses raw SQL for atomic upsert to prevent race conditions
   */
  private async storeCruncher(address: string, data: any, blocktime: string | null): Promise<void> {
    const name = data.name || 'Unknown';
    const wallet = data.wallet || address;

    await this.atomicUpsert(
      'cruncher',
      ['address', 'name', 'wallet', 'blocktime'],
      [address, name, wallet, blocktime],
    );
  }

  /**
   * Store Crunch account with atomic blocktime checking
   */
  private async storeCrunch(address: string, data: any, blocktime: string | null): Promise<void> {
    const name = data.name || data.crunchId || 'Unknown';
    const payoutAmount = data.payoutAmount || 0;
    const maxModels = data.maxModels || 0;
    const crunchState = this.mapCrunchState(data.state);
    const rewardVault = data.rewardVault || data.rewardPool || address;
    const coordinatorAddress = data.coordinator || data.coordinatorAddress;

    // Look up coordinator UUID from address
    const coordinator = await this.coordinatorRepo.findOne({
      where: { address: coordinatorAddress },
    });

    if (!coordinator) {
      this.logger.error(`Cannot find coordinator ${coordinatorAddress} for crunch ${address}`);
      return;
    }

    await this.atomicUpsert(
      'crunch',
      ['address', 'name', 'payout_amount', 'max_models', 'crunch_state', 'reward_vault', 'coordinator_id', 'blocktime'],
      [address, name, payoutAmount, maxModels, crunchState, rewardVault, coordinator.id, blocktime],
    );
  }

  /**
   * Store Model account with atomic blocktime checking
   * Model only has owner (cruncher), not crunch
   * Crunch relationship is established via crunch_models junction table
   */
  private async storeModel(address: string, data: any, blocktime: string | null): Promise<void> {
    const modelId = data.modelId || data.id || 'unknown';
    const submissionId = data.submissionId || 'unknown';
    const resourceId = data.resourceId || 'unknown';
    const hardwareType = this.mapHardwareType(data.hardwareType);
    const modelHost = this.mapModelHost(data.modelHost);
    const metadata = data.metadata || null;
    const cruncherAddress = data.owner || data.cruncherAddress; // Model.owner is the cruncher

    // Look up cruncher UUID from address
    const cruncher = await this.cruncherRepo.findOne({
      where: { address: cruncherAddress },
    });

    if (!cruncher) {
      this.logger.error(`Cannot find cruncher ${cruncherAddress} for model ${address}`);
      return;
    }

    await this.atomicUpsert(
      'model',
      ['model_id', 'address', 'submission_id', 'resource_id', 'hardware_type', 'model_host', 'metadata', 'cruncher_id', 'blocktime'],
      [modelId, address, submissionId, resourceId, hardwareType, modelHost, JSON.stringify(metadata), cruncher.id, blocktime],
    );
  }

  /**
   * Store Checkpoint account with atomic blocktime checking
   * Also extracts and stores prizes[] array as checkpoint_prize rows
   */
  private async storeCheckpoint(address: string, data: any, blocktime: string | null): Promise<void> {
    const index = data.checkpointIndex || data.index || 0;
    const checkpointStatus = this.mapCheckpointStatus(data.status);
    const crunchAddress = data.crunch || data.crunchAddress;

    // Look up crunch UUID from address
    const crunch = await this.crunchRepo.findOne({
      where: { address: crunchAddress },
    });

    if (!crunch) {
      this.logger.error(`Cannot find crunch ${crunchAddress} for checkpoint ${address}`);
      return;
    }

    // Store the Checkpoint account
    await this.atomicUpsert(
      'checkpoint',
      ['address', 'index', 'checkpoint_status', 'crunch_id', 'blocktime'],
      [address, index, checkpointStatus, crunch.id, blocktime],
    );

    // Extract and store prizes[] array
    const prizes = data.prizes || [];
    this.logger.debug(`Checkpoint ${address} has ${prizes.length} prizes to extract`);

    for (const prize of prizes) {
      try {
        await this.storeCheckpointPrizeFromArray(address, crunchAddress, prize);
      } catch (error) {
        this.logger.error(
          `Failed to store prize for checkpoint ${address}, cruncher_index ${prize.cruncherIndex}:`,
          error,
        );
      }
    }
  }

  /**
   * Store a single prize from Checkpoint.prizes[] array
   * Resolves cruncher_index → cruncher_address via cruncher_crunch lookup
   */
  private async storeCheckpointPrizeFromArray(
    checkpointAddress: string,
    crunchAddress: string,
    prize: any,
  ): Promise<void> {
    const cruncherIndex = prize.cruncherIndex || prize.cruncher_index;
    const prizeAmount = prize.prize || 0;
    const claimed = prize.claimed || false;

    // Resolve cruncher_index → cruncher_address
    const cruncherAddress = await this.cruncherRegistrationService.resolveCruncherIndex(
      crunchAddress,
      cruncherIndex,
    );

    if (!cruncherAddress) {
      this.logger.warn(
        `Cannot resolve cruncher_index ${cruncherIndex} for crunch ${crunchAddress} - cruncher not registered?`,
      );
      return;
    }

    // Look up checkpoint UUID from address
    const checkpoint = await this.checkpointRepo.findOne({
      where: { address: checkpointAddress },
    });

    if (!checkpoint) {
      this.logger.error(`Cannot find checkpoint ${checkpointAddress} for prize`);
      return;
    }

    // Look up cruncher UUID from address
    const cruncher = await this.cruncherRepo.findOne({
      where: { address: cruncherAddress },
    });

    if (!cruncher) {
      this.logger.error(`Cannot find cruncher ${cruncherAddress} for prize`);
      return;
    }

    // Store the prize (no blocktime check for prizes)
    await this.atomicUpsert(
      'checkpoint_prize',
      ['checkpoint_id', 'cruncher_id', 'prize', 'claimed'],
      [checkpoint.id, cruncher.id, prizeAmount, claimed],
      ['checkpoint_id', 'cruncher_id'], // Compound unique constraint
      false, // No blocktime check
    );
  }

  /**
   * Store CrunchModels account - extracts models[] array into crunch_models table
   * Note: The CrunchModels account itself is not stored, only the models[] array
   */
  private async storeCrunchModels(address: string, data: any, blocktime: string | null): Promise<void> {
    const crunchAddress = data.crunchId || data.crunch;
    const models = data.models || [];

    this.logger.debug(`CrunchModels ${address} has ${models.length} models to extract`);

    for (const activeModel of models) {
      try {
        await this.storeCrunchModelFromArray(crunchAddress, activeModel);
      } catch (error) {
        this.logger.error(
          `Failed to store active model for crunch ${crunchAddress}, model ${activeModel.modelKey}:`,
          error,
        );
      }
    }
  }

  /**
   * Store a single active model from CrunchModels.models[] array
   * Cruncher relationship comes through model.cruncher_id, not from cruncher_index
   */
  private async storeCrunchModelFromArray(
    crunchAddress: string,
    activeModel: any,
  ): Promise<void> {
    const modelAddress = activeModel.modelKey || activeModel.model_key;
    const desiredState = this.mapDesiredState(activeModel.desiredState || activeModel.desired_state);

    // Look up crunch UUID from address
    const crunch = await this.crunchRepo.findOne({
      where: { address: crunchAddress },
    });

    if (!crunch) {
      this.logger.error(`Cannot find crunch ${crunchAddress} for crunch_models`);
      return;
    }

    // Look up model UUID from address
    const model = await this.modelRepo.findOne({
      where: { address: modelAddress },
    });

    if (!model) {
      this.logger.error(`Cannot find model ${modelAddress} for crunch_models`);
      return;
    }

    // Store the crunch_models entry (no blocktime check)
    // Note: cruncher relationship comes through model.cruncher_id, not from cruncher_index
    await this.atomicUpsert(
      'crunch_models',
      ['crunch_id', 'model_id', 'state'],
      [crunch.id, model.id, desiredState],
      ['crunch_id', 'model_id'], // Compound unique constraint
      false, // No blocktime check
    );
  }

  /**
   * Store CheckpointPrize account (deprecated - should not be called)
   * CheckpointPrize is nested in Checkpoint.prizes[], not a separate account
   */
  private async storeCheckpointPrize(data: any): Promise<void> {
    this.logger.warn('storeCheckpointPrize called - CheckpointPrize should be extracted from Checkpoint.prizes[]');
    // Legacy method - prizes should be extracted from Checkpoint account
  }

  /**
   * Update slot processing progress
   */
  async updateSlotsProcessed(process: string, fromSlot: number, toSlot: number): Promise<void> {
    await this.dataSource.query(
      `
      INSERT INTO slots_processed (process, from_slot, to_slot, last_updated)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (process)
      DO UPDATE SET
        from_slot = EXCLUDED.from_slot,
        to_slot = EXCLUDED.to_slot,
        last_updated = NOW()
    `,
      [process, fromSlot, toSlot],
    );
  }

  /**
   * Get slot processing progress
   */
  async getSlotsProcessed(process: string): Promise<{ fromSlot: number; toSlot: number } | null> {
    const result = await this.dataSource.query(
      'SELECT from_slot, to_slot FROM slots_processed WHERE process = $1',
      [process],
    );
    if (result.length === 0) {
      return null;
    }
    return {
      fromSlot: result[0].from_slot,
      toSlot: result[0].to_slot,
    };
  }

  /**
   * Helper: Group accounts by type
   */
  private groupByAccountType(accounts: DecodedAccount[]): Record<string, DecodedAccount[]> {
    const grouped: Record<string, DecodedAccount[]> = {};
    for (const account of accounts) {
      if (!grouped[account.accountType]) {
        grouped[account.accountType] = [];
      }
      grouped[account.accountType].push(account);
    }
    return grouped;
  }

  /**
   * Helper: Map coordinator state
   */
  private mapCoordinatorState(state: any): CoordinatorState {
    if (typeof state === 'object') {
      if (state.pending !== undefined) return CoordinatorState.PENDING;
      if (state.approved !== undefined) return CoordinatorState.APPROVED;
      if (state.rejected !== undefined) return CoordinatorState.REJECTED;
    }
    if (typeof state === 'string') {
      return state as CoordinatorState;
    }
    return CoordinatorState.PENDING;
  }

  /**
   * Helper: Map crunch state
   */
  private mapCrunchState(state: any): CrunchState {
    if (typeof state === 'object') {
      if (state.created !== undefined) return CrunchState.CREATED;
      if (state.started !== undefined) return CrunchState.STARTED;
      if (state.ended !== undefined) return CrunchState.ENDED;
      if (state.marginPaidout !== undefined) return CrunchState.MARGIN_PAIDOUT;
      if (state.drained !== undefined) return CrunchState.DRAINED;
    }
    if (typeof state === 'string') {
      return state as CrunchState;
    }
    return CrunchState.CREATED;
  }

  /**
   * Helper: Map checkpoint status
   */
  private mapCheckpointStatus(status: any): CheckpointStatus {
    if (typeof status === 'object') {
      if (status.loadingPrizes !== undefined) return CheckpointStatus.LOADING_PRIZES;
      if (status.loadedPrizes !== undefined) return CheckpointStatus.LOADED_PRIZES;
      if (status.fullyClaimed !== undefined) return CheckpointStatus.FULLY_CLAIMED;
    }
    if (typeof status === 'string') {
      return status as CheckpointStatus;
    }
    return CheckpointStatus.LOADING_PRIZES;
  }

  /**
   * Helper: Map hardware type
   */
  private mapHardwareType(hardwareType: any): HardwareType {
    if (typeof hardwareType === 'object') {
      if (hardwareType.cpu !== undefined) return HardwareType.CPU;
      if (hardwareType.gpu !== undefined) return HardwareType.GPU;
    }
    if (typeof hardwareType === 'string') {
      return hardwareType.toUpperCase() as HardwareType;
    }
    return HardwareType.CPU;
  }

  /**
   * Helper: Map model host
   */
  private mapModelHost(modelHost: any): ModelHost {
    if (typeof modelHost === 'object') {
      if (modelHost.phala !== undefined) return ModelHost.PHALA;
      if (modelHost.awsecs !== undefined) return ModelHost.AWSECS;
    }
    if (typeof modelHost === 'string') {
      return modelHost.toUpperCase() as ModelHost;
    }
    return ModelHost.PHALA;
  }

  /**
   * Helper: Map desired state
   */
  private mapDesiredState(state: any): string {
    if (typeof state === 'object') {
      if (state.start !== undefined) return 'START';
      if (state.stop !== undefined) return 'STOP';
    }
    if (typeof state === 'string') {
      return state.toUpperCase();
    }
    return 'START';
  }
}
