import { ObjectType, Field, HideField, Float, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Work } from '../../works/entities/work.entity';

@Entity({ name: 'analytics_admin_financials_kpis' })
@ObjectType()
export class AnalyticsAdminFinancialsKpi {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'work_type_id', type: 'bigint', nullable: true })
  @HideField()
  workTypeId?: number;

  @Column({ name: 'work_name', type: 'varchar', length: 255, nullable: true })
  @Field(() => String, { nullable: true })
  workName?: string;

  @Column({ name: 'total_revenue_nio', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  totalRevenueNio: number;

  @Column({ name: 'total_revenue_usd', type: 'decimal', precision: 12, scale: 2, default: 0 })
  @Field(() => Float)
  totalRevenueUsd: number;

  @Column({ name: 'average_booking_price', type: 'decimal', precision: 10, scale: 2, default: 0 })
  @Field(() => Float)
  averageBookingPrice: number;

  @Column({ name: 'total_completed_jobs', type: 'integer', default: 0 })
  @Field(() => Int)
  totalCompletedJobs: number;

  @Column({ name: 'last_transaction_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  lastTransactionAt?: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => Work, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'work_type_id' })
  @Field(() => Work, { nullable: true })
  workType?: Work;
}
