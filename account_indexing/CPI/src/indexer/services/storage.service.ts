import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { DecodedAccount } from './decode.service';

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
        case 'CheckpointPrize':
          await this.storeCheckpointPrize(data);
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
   * Store Coordinator account with atomic blocktime checking
   */
  private async storeCoordinator(address: string, data: any, blocktime: string | null): Promise<void> {
    const coordinatorState = this.mapCoordinatorState(data.state);
    const name = data.name || 'Unknown';

    await this.dataSource.query(
      `
      INSERT INTO coordinator (address, coordinator_state, name, blocktime, created_at, updated_at)
      VALUES ($1, $2, $3, $4, NOW(), NOW())
      ON CONFLICT (address)
      DO UPDATE SET
        coordinator_state = EXCLUDED.coordinator_state,
        name = EXCLUDED.name,
        blocktime = EXCLUDED.blocktime,
        updated_at = NOW()
      WHERE coordinator.blocktime IS NULL OR EXCLUDED.blocktime IS NULL OR EXCLUDED.blocktime > coordinator.blocktime
      `,
      [address, coordinatorState, name, blocktime],
    );
  }

  /**
   * Store Cruncher account with atomic blocktime checking
   */
  private async storeCruncher(address: string, data: any, blocktime: string | null): Promise<void> {
    const name = data.name || 'Unknown';
    const wallet = data.wallet || address;

    await this.dataSource.query(
      `
      INSERT INTO cruncher (address, name, wallet, blocktime, created_at, updated_at)
      VALUES ($1, $2, $3, $4, NOW(), NOW())
      ON CONFLICT (address)
      DO UPDATE SET
        name = EXCLUDED.name,
        wallet = EXCLUDED.wallet,
        blocktime = EXCLUDED.blocktime,
        updated_at = NOW()
      WHERE cruncher.blocktime IS NULL OR EXCLUDED.blocktime IS NULL OR EXCLUDED.blocktime > cruncher.blocktime
      `,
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

    await this.dataSource.query(
      `
      INSERT INTO crunch (address, name, payout_amount, max_models, crunch_state, reward_vault, coordinator_address, blocktime, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
      ON CONFLICT (address)
      DO UPDATE SET
        name = EXCLUDED.name,
        payout_amount = EXCLUDED.payout_amount,
        max_models = EXCLUDED.max_models,
        crunch_state = EXCLUDED.crunch_state,
        reward_vault = EXCLUDED.reward_vault,
        coordinator_address = EXCLUDED.coordinator_address,
        blocktime = EXCLUDED.blocktime,
        updated_at = NOW()
      WHERE crunch.blocktime IS NULL OR EXCLUDED.blocktime IS NULL OR EXCLUDED.blocktime > crunch.blocktime
      `,
      [address, name, payoutAmount, maxModels, crunchState, rewardVault, coordinatorAddress, blocktime],
    );
  }

  /**
   * Store Model account with atomic blocktime checking
   */
  private async storeModel(address: string, data: any, blocktime: string | null): Promise<void> {
    const modelId = data.modelId || data.id || 'unknown';
    const submissionId = data.submissionId || 'unknown';
    const resourceId = data.resourceId || 'unknown';
    const hardwareType = this.mapHardwareType(data.hardwareType);
    const modelHost = this.mapModelHost(data.modelHost);
    const metadata = data.metadata || null;
    const crunchAddress = data.crunch || data.crunchAddress || null; // Allow NULL for orphaned models

    await this.dataSource.query(
      `
      INSERT INTO model (model_id, address, submission_id, resource_id, hardware_type, model_host, metadata, crunch_address, blocktime, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
      ON CONFLICT (address)
      DO UPDATE SET
        model_id = EXCLUDED.model_id,
        submission_id = EXCLUDED.submission_id,
        resource_id = EXCLUDED.resource_id,
        hardware_type = EXCLUDED.hardware_type,
        model_host = EXCLUDED.model_host,
        metadata = EXCLUDED.metadata,
        crunch_address = EXCLUDED.crunch_address,
        blocktime = EXCLUDED.blocktime,
        updated_at = NOW()
      WHERE model.blocktime IS NULL OR EXCLUDED.blocktime IS NULL OR EXCLUDED.blocktime > model.blocktime
      `,
      [modelId, address, submissionId, resourceId, hardwareType, modelHost, JSON.stringify(metadata), crunchAddress, blocktime],
    );
  }

  /**
   * Store Checkpoint account with atomic blocktime checking
   */
  private async storeCheckpoint(address: string, data: any, blocktime: string | null): Promise<void> {
    const index = data.checkpointIndex || data.index || 0;
    const checkpointStatus = this.mapCheckpointStatus(data.status);
    const crunchAddress = data.crunch || data.crunchAddress;

    await this.dataSource.query(
      `
      INSERT INTO checkpoint (address, "index", checkpoint_status, crunch_address, blocktime, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
      ON CONFLICT (address)
      DO UPDATE SET
        "index" = EXCLUDED."index",
        checkpoint_status = EXCLUDED.checkpoint_status,
        crunch_address = EXCLUDED.crunch_address,
        blocktime = EXCLUDED.blocktime,
        updated_at = NOW()
      WHERE checkpoint.blocktime IS NULL OR EXCLUDED.blocktime IS NULL OR EXCLUDED.blocktime > checkpoint.blocktime
      `,
      [address, index, checkpointStatus, crunchAddress, blocktime],
    );
  }

  /**
   * Store CheckpointPrize account
   */
  private async storeCheckpointPrize(data: any): Promise<void> {
    // CheckpointPrize doesn't have its own address, use composite key
    const prize = this.checkpointPrizeRepo.create({
      prize: data.prizeAmount || data.prize || 0,
      claimed: data.claimed || false,
      checkpointAddress: data.checkpoint || data.checkpointAddress,
      cruncherAddress: data.cruncher || data.cruncherAddress,
    });

    await this.checkpointPrizeRepo.save(prize);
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
}
