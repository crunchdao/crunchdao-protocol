import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CoordinatorEntity } from './entities/coordinator.entity';
import { CruncherEntity } from './entities/cruncher.entity';
import { CrunchEntity } from './entities/crunch.entity';
import { ModelEntity } from './entities/model.entity';
import { CheckpointEntity } from './entities/checkpoint.entity';
import { CheckpointPrizeEntity } from './entities/checkpoint-prize.entity';
import { CruncherCrunchEntity } from './entities/cruncher-crunch.entity';
import { CrunchModelsEntity } from './entities/crunch-models.entity';
import { SlotsProcessedEntity } from './entities/slots-processed.entity';
import { EventEntity } from './entities/event.entity';

@Module({
  imports: [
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
  exports: [TypeOrmModule],
})
export class DatabaseModule {}
