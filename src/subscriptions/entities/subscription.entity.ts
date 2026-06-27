import { ObjectType, Field, HideField } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { SubscriptionInvoice } from './subscription-invoice.entity';
import { SubscriptionStatus } from '../../../utils/enums';

@Entity({ name: 'subscriptions' })
@ObjectType()
export class Subscription {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'user_id', type: 'bigint', unique: true })
  @HideField()
  userId: number;

  @Column({
    name: 'stripe_customer_id',
    type: 'varchar',
    length: 255,
    unique: true,
  })
  @Field(() => String)
  stripeCustomerId: string;

  @Column({
    name: 'stripe_subscription_id',
    type: 'varchar',
    length: 255,
    unique: true,
    nullable: true,
  })
  @Field(() => String, { nullable: true })
  stripeSubscriptionId?: string;

  @Column({ name: 'stripe_price_id', type: 'varchar', length: 255 })
  @Field(() => String)
  stripePriceId: string;

  @Column({
    type: 'enum',
    enum: SubscriptionStatus,
    default: SubscriptionStatus.INCOMPLETE,
  })
  @Field(() => SubscriptionStatus)
  status: SubscriptionStatus;

  @Column({ name: 'current_period_start', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  currentPeriodStart?: Date;

  @Column({ name: 'current_period_end', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  currentPeriodEnd?: Date;

  @Column({ name: 'cancel_at_period_end', type: 'boolean', default: false })
  @Field(() => Boolean)
  cancelAtPeriodEnd: boolean;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @OneToOne(() => User, (user) => user.subscription, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @OneToMany(() => SubscriptionInvoice, (invoice) => invoice.subscription)
  @Field(() => [SubscriptionInvoice], { nullable: 'items' })
  invoices?: SubscriptionInvoice[];
}
