import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { CrunchEntity } from './crunch.entity';
import { ModelEntity } from './model.entity';

export enum DesiredState {
  START = 'START',
  STOP = 'STOP',
}

@Entity('crunch_models')
export class CrunchModelsEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({
    type: 'enum',
    enum: DesiredState,
    name: 'state',
  })
  desiredState: DesiredState;

  @Column({ type: 'uuid', name: 'crunch_id' })
  crunchId: string;

  @Column({ type: 'uuid', name: 'model_id' })
  modelId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CrunchEntity, (crunch) => crunch.crunchModels, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'crunch_id', referencedColumnName: 'id' })
  crunch: CrunchEntity;

  @ManyToOne(() => ModelEntity, (model) => model.crunchModels, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'model_id', referencedColumnName: 'id' })
  model: ModelEntity;
}
