import { ObjectType, Field, HideField, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Booking } from './booking.entity';

@Entity({ name: 'reviews' })
@ObjectType()
export class Review {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'booking_id', type: 'bigint', unique: true })
  @HideField()
  bookingId: number;

  @Column({ name: 'client_id', type: 'bigint' })
  @HideField()
  clientId: number;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ type: 'integer' })
  @Field(() => Int)
  rating: number;

  @Column({ type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  comment?: string;

  @Column({ name: 'reply_text', type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  replyText?: string;

  @Column({ name: 'replyAt', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  replyAt?: Date;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @OneToOne(() => Booking, (booking) => booking.review, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'booking_id' })
  @Field(() => Booking)
  booking: Booking;

  @ManyToOne(() => User, (user) => user.reviewsGiven, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'client_id' })
  @Field(() => User)
  client: User;

  @ManyToOne(() => User, (user) => user.reviewsReceived, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;
}
