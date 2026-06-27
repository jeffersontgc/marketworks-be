import { ObjectType, Field, HideField, Int, Float } from '@nestjs/graphql';
import { Entity, PrimaryGeneratedColumn, Column, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'analytics_admin_subscriptions_kpis' })
@ObjectType()
export class AnalyticsAdminSubscriptionsKpi {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'total_active_subscribers', type: 'integer', default: 0 })
  @Field(() => Int)
  totalActiveSubscribers: number;

  @Column({ name: 'total_past_due_subscribers', type: 'integer', default: 0 })
  @Field(() => Int)
  totalPastDueSubscribers: number;

  @Column({ name: 'total_cancelled_subscribers', type: 'integer', default: 0 })
  @Field(() => Int)
  totalCancelledSubscribers: number;

  @Column({ name: 'monthly_recurring_revenue', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  monthlyRecurringRevenue: number;

  @Column({ name: 'total_collected_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  totalCollectedUsd: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;
}
