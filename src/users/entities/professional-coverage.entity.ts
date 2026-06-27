import { ObjectType, Field, HideField, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';

@Entity({ name: 'professional_coverages' })
@ObjectType()
export class ProfessionalCoverage {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ name: 'all_coverage', type: 'boolean', default: false })
  @Field(() => Boolean)
  allCoverage: boolean;

  @Column({ type: 'varchar', length: 150, nullable: true })
  @Field(() => String, { nullable: true })
  label?: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @Field(() => Float, { nullable: true })
  latitude?: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @Field(() => Float, { nullable: true })
  longitude?: number;

  @Column({ name: 'radius_km', type: 'decimal', precision: 5, scale: 2, nullable: true })
  @Field(() => Float, { nullable: true })
  radiusKm?: number;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @ManyToOne(() => User, (user) => user.coverages, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id' })
  user: User;
}
