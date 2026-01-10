import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { CrunchEntity } from './crunch.entity';

export enum CoordinatorState {
  PENDING = 'Pending',
  APPROVED = 'Approved',
  REJECTED = 'Rejected',
}

@Entity('coordinator')
export class CoordinatorEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 44, unique: true })
  address: string;

  @Column({
    type: 'enum',
    enum: CoordinatorState,
    name: 'coordinator_state',
  })
  coordinatorState: CoordinatorState;

  @Column({ type: 'varchar', length: 32 })
  name: string;

  @Column({ type: 'bigint', nullable: true })
  blocktime: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @OneToMany(() => CrunchEntity, (crunch) => crunch.coordinator)
  crunches: CrunchEntity[];
}
