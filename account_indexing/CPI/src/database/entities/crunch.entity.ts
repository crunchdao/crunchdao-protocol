import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { CoordinatorEntity } from './coordinator.entity';
import { ModelEntity } from './model.entity';
import { CheckpointEntity } from './checkpoint.entity';
import { CruncherCrunchEntity } from './cruncher-crunch.entity';
import { CrunchModelsEntity } from './crunch-models.entity';

export enum CrunchState {
  CREATED = 'Created',
  STARTED = 'Started',
  ENDED = 'Ended',
  MARGIN_PAIDOUT = 'MarginPaidout',
  DRAINED = 'Drained',
}

@Entity('crunch')
export class CrunchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 44, unique: true })
  address: string;

  @Column({ type: 'varchar', length: 32 })
  name: string;

  @Column({ type: 'integer', name: 'payout_amount' })
  payoutAmount: number;

  @Column({ type: 'integer', name: 'max_models' })
  maxModels: number;

  @Column({
    type: 'enum',
    enum: CrunchState,
    name: 'crunch_state',
  })
  crunchState: CrunchState;

  @Column({ type: 'varchar', length: 44, name: 'reward_vault' })
  rewardVault: string;

  @Column({ type: 'varchar', length: 44, name: 'coordinator_address' })
  coordinatorAddress: string;

  @Column({ type: 'bigint', nullable: true })
  blocktime: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CoordinatorEntity, (coordinator) => coordinator.crunches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'coordinator_address', referencedColumnName: 'address' })
  coordinator: CoordinatorEntity;

  @OneToMany(() => ModelEntity, (model) => model.crunch)
  models: ModelEntity[];

  @OneToMany(() => CheckpointEntity, (checkpoint) => checkpoint.crunch)
  checkpoints: CheckpointEntity[];

  @OneToMany(() => CruncherCrunchEntity, (cruncherCrunch) => cruncherCrunch.crunch)
  cruncherCrunches: CruncherCrunchEntity[];

  @OneToMany(() => CrunchModelsEntity, (crunchModels) => crunchModels.crunch)
  crunchModels: CrunchModelsEntity[];
}
