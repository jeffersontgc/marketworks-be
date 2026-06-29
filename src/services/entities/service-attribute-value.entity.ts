import { ObjectType, Field, HideField, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Service } from './service.entity';
import { WorkAttribute } from '../../works/entities/work-attribute.entity';

/**
 * Valor que un servicio asignó a un atributo de su oficio. Una fila por
 * atributo. Para SELECT se usa `optionValues` (array, filtrable con GIN).
 */
@Entity({ name: 'service_attribute_values' })
@Unique('uq_service_attribute', ['serviceId', 'attributeId'])
@Index('idx_service_attr_value_service', ['serviceId'])
@Index('idx_service_attr_value_attr', ['attributeId'])
@ObjectType()
export class ServiceAttributeValue {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'service_id', type: 'bigint' })
  @HideField()
  serviceId: number;

  @Column({ name: 'attribute_id', type: 'bigint' })
  @HideField()
  attributeId: number;

  /** Clave del atributo (denormalizada para lectura/filtrado simple). */
  @Column({ name: 'attribute_key', type: 'varchar', length: 80 })
  @Field(() => String)
  attributeKey: string;

  /** Valores de opción seleccionados (SINGLE/MULTI). Filtrable con índice GIN. */
  @Column({ name: 'option_values', type: 'text', array: true, nullable: true })
  @Field(() => [String], { nullable: 'itemsAndList' })
  optionValues?: string[];

  @Column({ name: 'value_text', type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  valueText?: string;

  @Column({
    name: 'value_number',
    type: 'decimal',
    precision: 12,
    scale: 2,
    nullable: true,
  })
  @Field(() => Float, { nullable: true })
  valueNumber?: number;

  @Column({ name: 'value_bool', type: 'boolean', nullable: true })
  @Field(() => Boolean, { nullable: true })
  valueBool?: boolean;

  @ManyToOne(() => Service, (service) => service.attributeValues, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'service_id' })
  @HideField()
  service?: Service;

  @ManyToOne(() => WorkAttribute, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'attribute_id' })
  @Field(() => WorkAttribute, { nullable: true })
  attribute?: WorkAttribute;
}
