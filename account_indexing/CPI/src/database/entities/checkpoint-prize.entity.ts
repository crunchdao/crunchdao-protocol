import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CheckpointEntity } from './checkpoint.entity';
import { CruncherEntity } from './cruncher.entity';

@Entity('checkpoint_prize')
export class CheckpointPrizeEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'integer' })
  prize: number;

  @Column({ type: 'boolean', default: false })
  claimed: boolean;

  @Column({ type: 'uuid', name: 'checkpoint_id' })
  checkpointId: string;

  @Column({ type: 'uuid', name: 'cruncher_id' })
  cruncherId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CheckpointEntity, (checkpoint) => checkpoint.prizes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'checkpoint_id', referencedColumnName: 'id' })
  checkpoint: CheckpointEntity;

  @ManyToOne(() => CruncherEntity, (cruncher) => cruncher.prizes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'cruncher_id', referencedColumnName: 'id' })
  cruncher: CruncherEntity;
}
