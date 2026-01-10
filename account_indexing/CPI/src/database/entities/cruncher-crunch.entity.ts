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

  @Column({ type: 'varchar', name: 'cruncher_index' })
  cruncherIndex: string;

  @Column({ type: 'varchar', length: 44, name: 'cruncher_address' })
  cruncherAddress: string;

  @Column({ type: 'varchar', length: 44, name: 'crunch_address' })
  crunchAddress: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  // Relations
  @ManyToOne(() => CruncherEntity, (cruncher) => cruncher.cruncherCrunches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'cruncher_address', referencedColumnName: 'address' })
  cruncher: CruncherEntity;

  @ManyToOne(() => CrunchEntity, (crunch) => crunch.cruncherCrunches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'crunch_address', referencedColumnName: 'address' })
  crunch: CrunchEntity;
}
