import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
} from 'typeorm';

@Entity('events')
export class EventEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', name: 'transaction_signature' })
  transactionSignature: string;

  @Column({ type: 'integer' })
  slot: number;

  @Column({ type: 'varchar' })
  name: string;

  @Column({ type: 'jsonb' })
  data: any;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
