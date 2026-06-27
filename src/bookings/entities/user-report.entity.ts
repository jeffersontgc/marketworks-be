import { ObjectType, Field, HideField } from '@nestjs/graphql';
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
import { User } from '../../users/entities/user.entity';
import { Booking } from './booking.entity';
import { ReportReason, ReportStatus } from '../../../utils/enums';

@Entity({ name: 'user_reports' })
@ObjectType()
export class UserReport {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'reporter_id', type: 'bigint' })
  @HideField()
  reporterId: number;

  @Column({ name: 'reported_id', type: 'bigint' })
  @HideField()
  reportedId: number;

  @Column({ name: 'booking_id', type: 'bigint', nullable: true })
  @HideField()
  bookingId?: number;

  @Column({ type: 'enum', enum: ReportReason })
  @Field(() => ReportReason)
  reason: ReportReason;

  @Column({ type: 'text' })
  @Field(() => String)
  description: string;

  @Column({ type: 'enum', enum: ReportStatus, default: ReportStatus.PENDING })
  @Field(() => ReportStatus)
  status: ReportStatus;

  @Column({ name: 'admin_notes', type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  adminNotes?: string;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @ManyToOne(() => User, (user) => user.reportsSubmitted, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'reporter_id' })
  @Field(() => User)
  reporter: User;

  @ManyToOne(() => User, (user) => user.reportsReceived, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'reported_id' })
  @Field(() => User)
  reported: User;

  @ManyToOne(() => Booking, (booking) => booking.reports, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'booking_id' })
  @Field(() => Booking, { nullable: true })
  booking?: Booking;
}
