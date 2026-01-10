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
import { CrunchEntity } from './crunch.entity';
import { CheckpointPrizeEntity } from './checkpoint-prize.entity';

export enum CheckpointStatus {
  LOADING_PRIZES = 'LoadingPrizes',
  LOADED_PRIZES = 'LoadedPrizes',
  FULLY_CLAIMED = 'FullyClaimed',
}

@Entity('checkpoint')
export class CheckpointEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 44, unique: true })
  address: string;

  @Column({ type: 'integer' })
  index: number;

  @Column({
    type: 'enum',
    enum: CheckpointStatus,
    name: 'checkpoint_status',
  })
  checkpointStatus: CheckpointStatus;

  @Column({ type: 'uuid', name: 'crunch_id' })
  crunchId: string;

  @Column({ type: 'bigint', nullable: true })
  blocktime: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CrunchEntity, (crunch) => crunch.checkpoints, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'crunch_id', referencedColumnName: 'id' })
  crunch: CrunchEntity;

  @OneToMany(() => CheckpointPrizeEntity, (prize) => prize.checkpoint)
  prizes: CheckpointPrizeEntity[];
}
