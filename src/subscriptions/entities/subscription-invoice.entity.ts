import { ObjectType, Field, HideField, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Subscription } from './subscription.entity';

@Entity({ name: 'subscription_invoices' })
@ObjectType()
export class SubscriptionInvoice {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'subscription_id', type: 'bigint' })
  @HideField()
  subscriptionId: number;

  @Column({ name: 'stripe_invoice_id', type: 'varchar', length: 255, unique: true })
  @Field(() => String)
  stripeInvoiceId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  @Field(() => Float)
  amount: number;

  @Column({ type: 'varchar', length: 3, default: 'USD' })
  @Field(() => String)
  currency: string;

  @Column({ name: 'invoice_pdf', type: 'varchar', length: 512, nullable: true })
  @Field(() => String, { nullable: true })
  invoicePdf?: string;

  @Column({ name: 'paid_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  paidAt?: Date;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @ManyToOne(() => Subscription, (sub) => sub.invoices, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'subscription_id' })
  subscription: Subscription;
}
