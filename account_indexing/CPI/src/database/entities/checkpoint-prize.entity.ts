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

  @Column({ type: 'varchar', length: 44, name: 'checkpoint_address' })
  checkpointAddress: string;

  @Column({ type: 'varchar', length: 44, name: 'cruncher_address' })
  cruncherAddress: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CheckpointEntity, (checkpoint) => checkpoint.prizes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'checkpoint_address', referencedColumnName: 'address' })
  checkpoint: CheckpointEntity;

  @ManyToOne(() => CruncherEntity, (cruncher) => cruncher.prizes, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'cruncher_address', referencedColumnName: 'address' })
  cruncher: CruncherEntity;
}
