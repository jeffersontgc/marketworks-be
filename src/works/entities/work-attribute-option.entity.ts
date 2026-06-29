import { ObjectType, Field, HideField, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { WorkAttribute } from './work-attribute.entity';

/** Opción de un atributo tipo SINGLE_SELECT / MULTI_SELECT. */
@Entity({ name: 'work_attribute_options' })
@Index('idx_work_attr_option_attr', ['attributeId'])
@ObjectType()
export class WorkAttributeOption {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'attribute_id', type: 'bigint' })
  @HideField()
  attributeId: number;

  /** Valor estable de la opción (ej. "moto"). Lo que se guarda y se filtra. */
  @Column({ type: 'varchar', length: 80 })
  @Field(() => String)
  value: string;

  /** Etiqueta visible (ej. "Moto"). */
  @Column({ type: 'varchar', length: 120 })
  @Field(() => String)
  label: string;

  @Column({ name: 'sort_order', type: 'int', default: 0 })
  @Field(() => Int)
  sortOrder: number;

  @ManyToOne(() => WorkAttribute, (attr) => attr.options, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'attribute_id' })
  @HideField()
  attribute?: WorkAttribute;
}
