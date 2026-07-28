import { ObjectType, Field, HideField, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { FaqAudience } from '../../utils/enums';

/** Pregunta frecuente editable desde console (sin release del app). */
@Entity({ name: 'support_faqs' })
@ObjectType()
export class SupportFaq {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ type: 'varchar', length: 500 })
  @Field(() => String)
  question: string;

  @Column({ type: 'text' })
  @Field(() => String)
  answer: string;

  /** A quién se muestra: todos, solo clientes o solo profesionales. */
  @Column({ type: 'enum', enum: FaqAudience, default: FaqAudience.ALL })
  @Field(() => FaqAudience)
  audience: FaqAudience;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  @Field(() => Int)
  sortOrder: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  @Field(() => Boolean)
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  @Field(() => Date)
  updatedAt: Date;
}
