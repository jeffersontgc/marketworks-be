import { ObjectType, Field, HideField, Int, Float } from '@nestjs/graphql';
import { Entity, PrimaryGeneratedColumn, Column, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'analytics_admin_marketplace_health' })
@ObjectType()
export class AnalyticsAdminMarketplaceHealth {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'total_registered_users', type: 'integer', default: 0 })
  @Field(() => Int)
  totalRegisteredUsers: number;

  @Column({ name: 'total_active_services', type: 'integer', default: 0 })
  @Field(() => Int)
  totalActiveServices: number;

  @Column({ name: 'total_chats_opened', type: 'integer', default: 0 })
  @Field(() => Int)
  totalChatsOpened: number;

  @Column({ name: 'total_bookings_pending', type: 'integer', default: 0 })
  @Field(() => Int)
  totalBookingsPending: number;

  @Column({ name: 'total_bookings_cancelled', type: 'integer', default: 0 })
  @Field(() => Int)
  totalBookingsCancelled: number;

  @Column({ name: 'total_bookings_completed', type: 'integer', default: 0 })
  @Field(() => Int)
  totalBookingsCompleted: number;

  @Column({ name: 'conversion_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  @Field(() => Float)
  conversionRate: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;
}
