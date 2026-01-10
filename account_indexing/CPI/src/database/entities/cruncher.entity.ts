import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { CruncherCrunchEntity } from './cruncher-crunch.entity';
import { CheckpointPrizeEntity } from './checkpoint-prize.entity';
import { ModelEntity } from './model.entity';

@Entity('cruncher')
export class CruncherEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 44, unique: true })
  address: string;

  @Column({ type: 'varchar', length: 32 })
  name: string;

  @Column({ type: 'varchar', length: 44 })
  wallet: string;

  @Column({ type: 'bigint', nullable: true })
  blocktime: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @OneToMany(
    () => CruncherCrunchEntity,
    (cruncherCrunch) => cruncherCrunch.cruncher,
  )
  cruncherCrunches: CruncherCrunchEntity[];

  @OneToMany(() => CheckpointPrizeEntity, (prize) => prize.cruncher)
  prizes: CheckpointPrizeEntity[];

  @OneToMany(() => ModelEntity, (model) => model.cruncher)
  models: ModelEntity[];
}
