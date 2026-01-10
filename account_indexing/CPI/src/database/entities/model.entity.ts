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
import { CruncherEntity } from './cruncher.entity';
import { CrunchModelsEntity } from './crunch-models.entity';

export enum HardwareType {
  CPU = 'CPU',
  GPU = 'GPU',
}

export enum ModelHost {
  PHALA = 'PHALA',
  AWSECS = 'AWSECS',
}

@Entity('model')
export class ModelEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40, name: 'model_id' })
  modelId: string;

  @Column({ type: 'varchar', length: 44, unique: true })
  address: string;

  @Column({ type: 'varchar', length: 40, name: 'submission_id' })
  submissionId: string;

  @Column({ type: 'varchar', length: 40, name: 'resource_id' })
  resourceId: string;

  @Column({
    type: 'enum',
    enum: HardwareType,
    name: 'hardware_type',
  })
  hardwareType: HardwareType;

  @Column({
    type: 'enum',
    enum: ModelHost,
    name: 'model_host',
  })
  modelHost: ModelHost;

  @Column({ type: 'jsonb', nullable: true })
  metadata: any;

  @Column({ type: 'uuid', name: 'cruncher_id' })
  cruncherId: string;

  @Column({ type: 'bigint', nullable: true })
  blocktime: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CruncherEntity, (cruncher) => cruncher.models, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'cruncher_id', referencedColumnName: 'id' })
  cruncher: CruncherEntity;

  @OneToMany(() => CrunchModelsEntity, (crunchModels) => crunchModels.model)
  crunchModels: CrunchModelsEntity[];
}
