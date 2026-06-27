import { ObjectType, Field, HideField, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { ReportReason, ReportStatus, BanStatus } from '../../../utils/enums';

@Entity({ name: 'analytics_admin_security_audits' })
@ObjectType()
export class AnalyticsAdminSecurityAudit {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'user_id', type: 'bigint' })
  @HideField()
  userId: number;

  @Column({ name: 'user_full_name', type: 'varchar', length: 255 })
  @Field(() => String)
  userFullName: string;

  @Column({ name: 'user_email', type: 'varchar', length: 255 })
  @Field(() => String)
  userEmail: string;

  @Column({ name: 'accumulated_reports', type: 'integer', default: 0 })
  @Field(() => Int)
  accumulatedReports: number;

  @Column({
    name: 'last_report_reason',
    type: 'enum',
    enum: ReportReason,
    nullable: true,
  })
  @Field(() => ReportReason, { nullable: true })
  lastReportReason?: ReportReason;

  @Column({
    name: 'last_report_status',
    type: 'enum',
    enum: ReportStatus,
    nullable: true,
  })
  @Field(() => ReportStatus, { nullable: true })
  lastReportStatus?: ReportStatus;

  @Column({
    name: 'current_ban_status',
    type: 'enum',
    enum: BanStatus,
    default: BanStatus.ACTIVE,
  })
  @Field(() => BanStatus)
  currentBanStatus: BanStatus;

  @Column({ name: 'ban_until', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  banUntil?: Date;

  @Column({ name: 'ban_reason', type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  banReason?: string;

  @Column({ name: 'last_incident_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  lastIncidentAt?: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  @Field(() => User)
  user: User;
}
