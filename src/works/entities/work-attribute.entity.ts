import { ObjectType, Field, HideField, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
  Unique,
} from 'typeorm';
import { Work } from './work.entity';
import { WorkAttributeOption } from './work-attribute-option.entity';
import { WorkAttributeType } from '../../utils/enums';

/**
 * Definición de un atributo especializado de un oficio (ej. para "Mecánico":
 * "¿Qué vehículos atendés?"). Maneja el formulario dinámico de creación de
 * servicio y el filtrado facetado del cliente.
 */
@Entity({ name: 'work_attributes' })
@Unique('uq_work_attribute_key', ['workId', 'key'])
@Index('idx_work_attribute_work', ['workId'])
@ObjectType()
export class WorkAttribute {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'work_id', type: 'bigint' })
  @HideField()
  workId: number;

  /** Clave estable del atributo dentro del oficio (ej. "vehiculos"). */
  @Column({ type: 'varchar', length: 80 })
  @Field(() => String)
  key: string;

  /** Etiqueta visible (ej. "¿Qué vehículos atendés?"). */
  @Column({ type: 'varchar', length: 200 })
  @Field(() => String)
  label: string;

  @Column({ name: 'type', type: 'enum', enum: WorkAttributeType })
  @Field(() => WorkAttributeType)
  type: WorkAttributeType;

  /** Texto de ayuda opcional debajo del campo. */
  @Column({ name: 'help_text', type: 'varchar', length: 255, nullable: true })
  @Field(() => String, { nullable: true })
  helpText?: string;

  /** Unidad para tipo NUMBER (ej. "años", "km"). */
  @Column({ type: 'varchar', length: 30, nullable: true })
  @Field(() => String, { nullable: true })
  unit?: string;

  /** Si el cliente puede filtrar por este atributo. */
  @Column({ name: 'is_filterable', type: 'boolean', default: true })
  @Field(() => Boolean)
  isFilterable: boolean;

  /** Orden de aparición en el formulario. */
  @Column({ name: 'sort_order', type: 'int', default: 0 })
  @Field(() => Int)
  sortOrder: number;

  /**
   * Atributo condicional: solo se muestra si el atributo padre `dependsOnKey`
   * tiene seleccionada la opción `dependsOnValue` (ej. "cilindrada" depende de
   * vehiculos = "moto").
   */
  @Column({ name: 'depends_on_key', type: 'varchar', length: 80, nullable: true })
  @Field(() => String, { nullable: true })
  dependsOnKey?: string;

  @Column({
    name: 'depends_on_value',
    type: 'varchar',
    length: 80,
    nullable: true,
  })
  @Field(() => String, { nullable: true })
  dependsOnValue?: string;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @HideField()
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @HideField()
  updatedAt: Date;

  @ManyToOne(() => Work, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'work_id' })
  @HideField()
  work?: Work;

  @OneToMany(() => WorkAttributeOption, (option) => option.attribute, {
    cascade: true,
  })
  @Field(() => [WorkAttributeOption], { nullable: 'items' })
  options?: WorkAttributeOption[];
}
