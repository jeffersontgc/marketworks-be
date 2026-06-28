import { ObjectType, Field, HideField, Int, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity({ name: 'analytics_professional_monthly' })
@Unique('uq_analytics_pro_monthly_period', ['professionalId', 'year', 'month'])
@ObjectType()
export class AnalyticsProfessionalMonthly {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ name: 'year', type: 'integer' })
  @Field(() => Int)
  year: number;

  @Column({ name: 'month', type: 'integer' })
  @Field(() => Int)
  month: number;

  @Column({ name: 'earned_nio', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  earnedNio: number;

  @Column({ name: 'jobs_completed_count', type: 'integer', default: 0 })
  @Field(() => Int)
  jobsCompletedCount: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;
}
