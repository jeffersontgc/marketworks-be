import { ObjectType, Field, HideField, Int, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity({ name: 'analytics_professional_financials' })
@ObjectType()
export class AnalyticsProfessionalFinancial {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ name: 'total_earned_nio', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  totalEarnedNio: number;

  @Column({ name: 'total_earned_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  totalEarnedUsd: number;

  @Column({ name: 'monthly_completed_jobs_count', type: 'integer', default: 0 })
  @Field(() => Int)
  monthlyCompletedJobsCount: number;

  @Column({ name: 'earned_this_month_nio', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  earnedThisMonthNio: number;

  @Column({ name: 'pending_earnings_nio', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  pendingEarningsNio: number;

  @Column({ name: 'jobs_completed_count', type: 'integer', default: 0 })
  @Field(() => Int)
  jobsCompletedCount: number;

  @Column({ name: 'jobs_cancelled_count', type: 'integer', default: 0 })
  @Field(() => Int)
  jobsCancelledCount: number;

  @Column({ name: 'last_work_completed_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  lastWorkCompletedAt?: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;
}
