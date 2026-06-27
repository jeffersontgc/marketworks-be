import { ObjectType, Field, HideField } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  JoinColumn,
  Relation,
} from 'typeorm';

import { Work } from '../../works/entities/work.entity';
import { BanStatus } from '../../../utils/enums';
import { UserDoc } from './user-doc.entity';
import { ProfessionalCoverage } from './professional-coverage.entity';
import { UserNotificationSetting } from './user-notification-setting.entity';
import { UserBlock } from './user-block.entity';
import { City } from '../../cities/entities/city.entity';
import { Municipality } from '../../municipalities/entities/municipality.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Review } from '../../bookings/entities/review.entity';
import { UserReport } from '../../bookings/entities/user-report.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { Service } from '../../services/entities/service.entity';
import { Subscription } from '../../subscriptions/entities/subscription.entity';

@Entity({ name: 'users' })
@ObjectType()
export class User {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ type: 'varchar', length: 100 })
  @Field(() => String)
  firstname: string;

  @Column({ type: 'varchar', length: 100 })
  @Field(() => String)
  lastname: string;

  @Column({ type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @Field(() => String, { nullable: true })
  phone?: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  @Field(() => String)
  email: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  @HideField()
  password?: string;

  @Column({
    name: 'auth_provider',
    type: 'varchar',
    length: 20,
    default: 'local',
  })
  @Field(() => String)
  authProvider: string;

  @Column({
    name: 'google_id',
    type: 'varchar',
    length: 255,
    unique: true,
    nullable: true,
  })
  @HideField()
  googleId?: string;

  @Column({
    name: 'picture_profile',
    type: 'varchar',
    length: 512,
    nullable: true,
  })
  @Field(() => String, { nullable: true })
  pictureProfile?: string;

  @Column({ name: 'city_id', type: 'bigint', nullable: true })
  @HideField()
  cityId?: number;

  @ManyToOne(() => City, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'city_id' })
  @Field(() => City, { nullable: true })
  city?: Relation<City>;

  @Column({ name: 'municipality_id', type: 'bigint', nullable: true })
  @HideField()
  municipalityId?: number;

  @ManyToOne(() => Municipality, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'municipality_id' })
  @Field(() => Municipality, { nullable: true })
  municipality?: Relation<Municipality>;

  @Column({ type: 'varchar', length: 255, nullable: true })
  @Field(() => String, { nullable: true })
  address?: string;

  @Column({ name: 'is_verified', type: 'boolean', default: false })
  @Field(() => Boolean)
  isVerified: boolean;

  @Column({ name: 'handles_emergencies', type: 'boolean', default: false })
  @Field(() => Boolean)
  handlesEmergencies: boolean;

  @Column({ name: 'is_bilingual', type: 'boolean', default: false })
  @Field(() => Boolean)
  isBilingual: boolean;

  @Column({ type: 'text', array: true, nullable: true })
  @Field(() => [String], { nullable: 'itemsAndList' })
  languages?: string[];

  @Column({ name: 'work_type_id', type: 'bigint', nullable: true })
  @HideField()
  workTypeId?: number;

  @Column({
    name: 'ban_type',
    type: 'enum',
    enum: BanStatus,
    default: BanStatus.ACTIVE,
  })
  @Field(() => BanStatus)
  banType: BanStatus;

  @Column({ name: 'ban_until', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  banUntil?: Date;

  @Column({ name: 'ban_reason', type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  banReason?: string;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  // ─── Relaciones del módulo users (sin dependencias circulares) ──────────────

  @ManyToOne(() => Work, (work) => work.users, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'work_type_id' })
  @Field(() => Work, { nullable: true })
  workType?: Work;

  @OneToMany(() => UserDoc, (doc) => doc.user)
  @Field(() => [UserDoc], { nullable: 'items' })
  docs?: UserDoc[];

  @OneToMany(() => ProfessionalCoverage, (coverage) => coverage.user)
  @Field(() => [ProfessionalCoverage], { nullable: 'items' })
  coverages?: ProfessionalCoverage[];

  @OneToOne(() => UserNotificationSetting, (settings) => settings.user)
  @Field(() => UserNotificationSetting, { nullable: true })
  notificationSettings?: UserNotificationSetting;

  @OneToMany(() => UserBlock, (block) => block.blocker)
  @HideField()
  blocksInitiated?: UserBlock[];

  @OneToMany(() => UserBlock, (block) => block.blocked)
  @HideField()
  blocksReceived?: UserBlock[];

  // ─── Relaciones inversas con otros módulos ──────────────────────────────────

  @OneToMany(() => Booking, (booking) => booking.client)
  @HideField()
  clientBookings?: Relation<Booking[]>;

  @OneToMany(() => Booking, (booking) => booking.professional)
  @HideField()
  professionalBookings?: Relation<Booking[]>;

  @OneToMany(() => Review, (review) => review.client)
  @HideField()
  reviewsGiven?: Relation<Review[]>;

  @OneToMany(() => Review, (review) => review.professional)
  @HideField()
  reviewsReceived?: Relation<Review[]>;

  @OneToMany(() => UserReport, (report) => report.reporter)
  @HideField()
  reportsSubmitted?: Relation<UserReport[]>;

  @OneToMany(() => UserReport, (report) => report.reported)
  @HideField()
  reportsReceived?: Relation<UserReport[]>;

  @OneToMany(() => Conversation, (conversation) => conversation.client)
  @HideField()
  clientConversations?: Relation<Conversation[]>;

  @OneToMany(() => Conversation, (conversation) => conversation.professional)
  @HideField()
  professionalConversations?: Relation<Conversation[]>;

  @OneToMany(() => Notification, (notification) => notification.user)
  @HideField()
  notifications?: Relation<Notification[]>;

  @OneToMany(() => Service, (service) => service.professional)
  @HideField()
  services?: Relation<Service[]>;

  @OneToOne(() => Subscription, (subscription) => subscription.user)
  @HideField()
  subscription?: Relation<Subscription>;
}
