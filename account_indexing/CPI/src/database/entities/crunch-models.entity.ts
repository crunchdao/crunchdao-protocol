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

  @Column({ type: 'varchar', length: 44, name: 'crunch_address' })
  crunchAddress: string;

  @Column({ type: 'varchar', length: 44, name: 'model_address' })
  modelAddress: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  // Relations
  @ManyToOne(() => CrunchEntity, (crunch) => crunch.crunchModels, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'crunch_address', referencedColumnName: 'address' })
  crunch: CrunchEntity;

  @ManyToOne(() => ModelEntity, (model) => model.crunchModels, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'model_address', referencedColumnName: 'address' })
  model: ModelEntity;
}
