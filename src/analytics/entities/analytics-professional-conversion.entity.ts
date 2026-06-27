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

@Entity({ name: 'analytics_professional_conversion' })
@ObjectType()
export class AnalyticsProfessionalConversion {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ name: 'chats_opened_count', type: 'integer', default: 0 })
  @Field(() => Int)
  chatsOpenedCount: number;

  @Column({ name: 'offers_sent_count', type: 'integer', default: 0 })
  @Field(() => Int)
  offersSentCount: number;

  @Column({ name: 'offers_accepted_count', type: 'integer', default: 0 })
  @Field(() => Int)
  offersAcceptedCount: number;

  @Column({ name: 'offers_rejected_count', type: 'integer', default: 0 })
  @Field(() => Int)
  offersRejectedCount: number;

  @Column({ name: 'chat_to_booking_rate', type: 'decimal', precision: 5, scale: 2, default: 0 })
  @Field(() => Float)
  chatToBookingRate: number;

  @Column({ name: 'last_negotiation_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  lastNegotiationAt?: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;
}
