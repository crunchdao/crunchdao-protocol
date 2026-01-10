import {
  Entity,
  Column,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('slots_processed')
export class SlotsProcessedEntity {
  @PrimaryColumn({ type: 'varchar', length: 255 })
  process: string;

  @UpdateDateColumn({ name: 'last_updated', type: 'timestamp' })
  lastUpdated: Date;

  @Column({ type: 'integer', name: 'from_slot' })
  fromSlot: number;

  @Column({ type: 'integer', name: 'to_slot' })
  toSlot: number;
}
