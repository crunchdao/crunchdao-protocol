import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { IngestionBackfillService } from './ingestion.backfill.service';
import { DecodeService } from './decode.service';
import { StorageService } from './storage.service';

export interface IndexerStats {
  startTime: number;
  endTime: number;
  durationMs: number;
  totalAccounts: number;
  fetched: number;
  decoded: number;
  stored: number;
  failed: {
    decode: number;
    storage: number;
  };
}

/**
 * IndexerService - Orchestrates the account indexing pipeline
 * Pipeline: Ingestion → Decode → Storage
 */
@Injectable()
export class IndexerService {
  private readonly logger = new Logger(IndexerService.name);
  private isRunning = false;
  private lastSync: Date | null = null;
  private readonly PROCESS_NAME = 'helius_backfill';

  constructor(
    private configService: ConfigService,
    private ingestionService: IngestionBackfillService,
    private decodeService: DecodeService,
    private storageService: StorageService,
  ) {}

  /**
   * Run full backfill - fetch all historical accounts and store them
   */
  async runBackfill(): Promise<IndexerStats> {
    if (this.isRunning) {
      throw new Error('Indexer is already running');
    }

    this.isRunning = true;
    const startTime = Date.now();
    const stats: IndexerStats = {
      startTime,
      endTime: 0,
      durationMs: 0,
      totalAccounts: 0,
      fetched: 0,
      decoded: 0,
      stored: 0,
      failed: {
        decode: 0,
        storage: 0,
      },
    };

    try {
      this.logger.log('Starting full backfill...');

      // Check if decode service is ready
      if (!this.decodeService.isReady()) {
        throw new Error('Decode service is not ready (IDL not loaded)');
      }

      // Step 1: Ingestion - Fetch all accounts
      this.logger.log('Step 1/3: Ingestion - Fetching accounts from Helius...');
      const rawAccounts = await this.ingestionService.fetchAll({
        encoding: 'base64',
        onProgress: (fetched, total, page) => {
          const percent = ((fetched / total) * 100).toFixed(1);
          this.logger.log(`  Progress: ${fetched}/${total} (${percent}%) - Page ${page}`);
        },
      });

      stats.fetched = rawAccounts.length;
      stats.totalAccounts = rawAccounts.length;
      this.logger.log(`Fetched ${rawAccounts.length} accounts`);

      // Step 2: Decode - Decode all accounts using Anchor IDL
      this.logger.log('Step 2/3: Decode - Decoding accounts...');
      const decodeResult = this.decodeService.decodeAll(rawAccounts);
      stats.decoded = decodeResult.decoded.length;
      stats.failed.decode = decodeResult.failed;
      this.logger.log(
        `Decoded ${decodeResult.decoded.length} accounts, ${decodeResult.failed} failed`,
      );

      // Step 3: Storage - Store all decoded accounts in database
      this.logger.log('Step 3/3: Storage - Storing accounts in database...');
      const storageResult = await this.storageService.storeAll(decodeResult.decoded);
      stats.stored = storageResult.stored;
      stats.failed.storage = storageResult.failed;
      this.logger.log(
        `Stored ${storageResult.stored} accounts, ${storageResult.failed} failed`,
      );

      // Update progress tracking
      await this.storageService.updateSlotsProcessed(this.PROCESS_NAME, 0, 0);

      // Calculate stats
      stats.endTime = Date.now();
      stats.durationMs = stats.endTime - stats.startTime;
      this.lastSync = new Date();

      this.logger.log('Backfill completed successfully');
      this.logStats(stats);

      return stats;
    } catch (error) {
      this.logger.error('Backfill failed:', error);
      throw error;
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Run incremental sync - fetch only accounts changed since last sync
   */
  async runIncrementalSync(changedSinceSlot?: number): Promise<IndexerStats> {
    if (this.isRunning) {
      throw new Error('Indexer is already running');
    }

    this.isRunning = true;
    const startTime = Date.now();
    const stats: IndexerStats = {
      startTime,
      endTime: 0,
      durationMs: 0,
      totalAccounts: 0,
      fetched: 0,
      decoded: 0,
      stored: 0,
      failed: {
        decode: 0,
        storage: 0,
      },
    };

    try {
      // If no slot provided, get last processed slot
      let slotToSync = changedSinceSlot;
      if (!slotToSync) {
        const lastProcessed = await this.storageService.getSlotsProcessed(this.PROCESS_NAME);
        if (lastProcessed) {
          slotToSync = lastProcessed.toSlot;
        }
      }

      this.logger.log(`Starting incremental sync${slotToSync ? ` from slot ${slotToSync}` : ''}...`);

      // Step 1: Ingestion
      const rawAccounts = await this.ingestionService.fetchAll({
        encoding: 'base64',
        changedSinceSlot: slotToSync,
        onProgress: (fetched, total) => {
          this.logger.log(`  Progress: ${fetched}/${total}`);
        },
      });

      if (rawAccounts.length === 0) {
        this.logger.log('No new accounts to sync');
        return stats;
      }

      stats.fetched = rawAccounts.length;
      stats.totalAccounts = rawAccounts.length;

      // Step 2: Decode
      const decodeResult = this.decodeService.decodeAll(rawAccounts);
      stats.decoded = decodeResult.decoded.length;
      stats.failed.decode = decodeResult.failed;

      // Step 3: Storage
      const storageResult = await this.storageService.storeAll(decodeResult.decoded);
      stats.stored = storageResult.stored;
      stats.failed.storage = storageResult.failed;

      // Update progress
      if (slotToSync) {
        await this.storageService.updateSlotsProcessed(this.PROCESS_NAME, slotToSync, slotToSync);
      }

      stats.endTime = Date.now();
      stats.durationMs = stats.endTime - stats.startTime;
      this.lastSync = new Date();

      this.logger.log('Incremental sync completed');
      this.logStats(stats);

      return stats;
    } catch (error) {
      this.logger.error('Incremental sync failed:', error);
      throw error;
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Periodic sync (runs every 5 minutes if enabled)
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async handlePeriodicSync() {
    const syncEnabled = this.configService.get<boolean>('BACKFILL_ENABLED', false);
    if (!syncEnabled) {
      return;
    }

    if (this.isRunning) {
      this.logger.warn('Skipping periodic sync - already running');
      return;
    }

    try {
      this.logger.log('Running periodic incremental sync...');
      await this.runIncrementalSync();
    } catch (error) {
      this.logger.error('Periodic sync failed:', error);
    }
  }

  /**
   * Get current indexer status
   */
  getStatus() {
    return {
      isRunning: this.isRunning,
      lastSync: this.lastSync,
      decodeServiceReady: this.decodeService.isReady(),
      accountTypes: this.decodeService.getAccountTypes(),
      programId: this.ingestionService.getProgramId(),
    };
  }

  /**
   * Log indexer statistics
   */
  private logStats(stats: IndexerStats) {
    this.logger.log('═'.repeat(80));
    this.logger.log('Indexer Statistics');
    this.logger.log('═'.repeat(80));
    this.logger.log(`Duration: ${stats.durationMs}ms (${(stats.durationMs / 1000).toFixed(2)}s)`);
    this.logger.log(`Total accounts: ${stats.totalAccounts}`);
    this.logger.log(`  Fetched: ${stats.fetched}`);
    this.logger.log(`  Decoded: ${stats.decoded} (${stats.failed.decode} failed)`);
    this.logger.log(`  Stored:  ${stats.stored} (${stats.failed.storage} failed)`);
    if (stats.totalAccounts > 0) {
      const avgTime = (stats.durationMs / stats.totalAccounts).toFixed(2);
      this.logger.log(`  Avg per account: ${avgTime}ms`);
    }
    this.logger.log('═'.repeat(80));
  }
}
