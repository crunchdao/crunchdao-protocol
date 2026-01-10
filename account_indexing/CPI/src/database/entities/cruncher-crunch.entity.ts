import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CruncherEntity } from './cruncher.entity';
import { CrunchEntity } from './crunch.entity';

@Entity('cruncher_crunch')
export class CruncherCrunchEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'integer', name: 'cruncher_index' })
  cruncherIndex: number;

  @Column({ type: 'uuid', name: 'cruncher_id' })
  cruncherId: string;

  @Column({ type: 'uuid', name: 'crunch_id' })
  crunchId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => CruncherEntity, (cruncher) => cruncher.cruncherCrunches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'cruncher_id', referencedColumnName: 'id' })
  cruncher: CruncherEntity;

  @ManyToOne(() => CrunchEntity, (crunch) => crunch.cruncherCrunches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'crunch_id', referencedColumnName: 'id' })
  crunch: CrunchEntity;
}
