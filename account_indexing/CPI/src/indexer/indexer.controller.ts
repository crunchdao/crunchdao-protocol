import { Controller, Get, Post, HttpCode, HttpStatus, Query } from '@nestjs/common';
import { IndexerService } from './services/indexer.service';

@Controller('indexer')
export class IndexerController {
  constructor(private readonly indexerService: IndexerService) {}

  /**
   * GET /indexer/status
   * Get current indexer status
   */
  @Get('status')
  getStatus() {
    return this.indexerService.getStatus();
  }

  /**
   * POST /indexer/backfill
   * Trigger full backfill of all historical accounts
   */
  @Post('backfill')
  @HttpCode(HttpStatus.ACCEPTED)
  async runBackfill() {
    // Run in background and return immediately
    this.indexerService.runBackfill().catch((error) => {
      console.error('Backfill error:', error);
    });

    return {
      message: 'Backfill started',
      status: 'processing',
    };
  }

  /**
   * POST /indexer/sync
   * Trigger incremental sync (only changed accounts since last sync)
   */
  @Post('sync')
  @HttpCode(HttpStatus.ACCEPTED)
  async runSync(@Query('slot') slot?: string) {
    const changedSinceSlot = slot ? parseInt(slot, 10) : undefined;

    // Run in background and return immediately
    this.indexerService.runIncrementalSync(changedSinceSlot).catch((error) => {
      console.error('Sync error:', error);
    });

    return {
      message: 'Incremental sync started',
      status: 'processing',
      changedSinceSlot,
    };
  }
}
