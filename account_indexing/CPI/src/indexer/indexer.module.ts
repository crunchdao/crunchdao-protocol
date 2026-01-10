import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';

// Services
import { IngestionBackfillService } from './services/ingestion.backfill.service';
import { DecodeService } from './services/decode.service';
import { StorageService } from './services/storage.service';
import { IndexerService } from './services/indexer.service';
import { CruncherRegistrationService } from './services/cruncher-registration.service';

// Entities
import { CoordinatorEntity } from '../database/entities/coordinator.entity';
import { CruncherEntity } from '../database/entities/cruncher.entity';
import { CrunchEntity } from '../database/entities/crunch.entity';
import { ModelEntity } from '../database/entities/model.entity';
import { CheckpointEntity } from '../database/entities/checkpoint.entity';
import { CheckpointPrizeEntity } from '../database/entities/checkpoint-prize.entity';
import { CruncherCrunchEntity } from '../database/entities/cruncher-crunch.entity';
import { CrunchModelsEntity } from '../database/entities/crunch-models.entity';
import { SlotsProcessedEntity } from '../database/entities/slots-processed.entity';
import { EventEntity } from '../database/entities/event.entity';

// Controller (optional - for API endpoints)
import { IndexerController } from './indexer.controller';

@Module({
  imports: [
    ConfigModule,
    TypeOrmModule.forFeature([
      CoordinatorEntity,
      CruncherEntity,
      CrunchEntity,
      ModelEntity,
      CheckpointEntity,
      CheckpointPrizeEntity,
      CruncherCrunchEntity,
      CrunchModelsEntity,
      SlotsProcessedEntity,
      EventEntity,
    ]),
  ],
  controllers: [IndexerController],
  providers: [
    IngestionBackfillService,
    DecodeService,
    StorageService,
    CruncherRegistrationService,
    IndexerService,
  ],
  exports: [IndexerService],
})
export class IndexerModule {}
