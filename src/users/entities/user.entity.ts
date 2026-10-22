import { ObjectType, Field, HideField } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';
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
import { BanStatus, VerificationStatus } from '../../utils/enums';
import { UserDoc } from './user-doc.entity';
import { ProfessionalCoverage } from './professional-coverage.entity';
import { UserAddress } from './user-address.entity';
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
import { Role } from '../../roles/entities/role.entity';

@Entity({ name: 'users' })
@ObjectType()
export class User {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @ApiProperty({
    description: 'Identificador único UUID del usuario',
    example: 'd3b07384-d113-49c3-a5f1-831818274771',
  })
  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @ApiProperty({ description: 'Nombre del usuario', example: 'Juan' })
  @Column({ type: 'varchar', length: 100 })
  @Field(() => String)
  firstname: string;

  @ApiProperty({ description: 'Apellido del usuario', example: 'Pérez' })
  @Column({ type: 'varchar', length: 100 })
  @Field(() => String)
  lastname: string;

  @Column({ type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  description?: string;

  @Column({ type: 'varchar', length: 50, nullable: true })
  @HideField() // privado: lo expone UsersResolver según user-privacy
  phone?: string;

  @ApiProperty({
    description: 'Correo electrónico único del usuario',
    example: 'juan.perez@example.com',
  })
  @Column({ type: 'varchar', length: 255, unique: true })
  @HideField() // privado: lo expone UsersResolver según user-privacy
  email: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  @HideField()
  password?: string;

  @Column({
    name: 'password_reset_code',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  @HideField()
  passwordResetCode?: string | null;

  @Column({ name: 'password_reset_expires', type: 'timestamp', nullable: true })
  @HideField()
  passwordResetExpires?: Date | null;

  @ApiProperty({ description: 'Proveedor de autenticación', example: 'local' })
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

  @ApiProperty({
    description: 'URL de la foto de perfil del usuario',
    example: 'https://example.com/foto.jpg',
    nullable: true,
  })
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

  /** Token de Expo Push para notificaciones push (por dispositivo/última sesión). */
  @Column({
    name: 'expo_push_token',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  @HideField()
  expoPushToken?: string | null;

  @Column({ name: 'municipality_id', type: 'bigint', nullable: true })
  @HideField()
  municipalityId?: number;

  @ManyToOne(() => Municipality, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'municipality_id' })
  @Field(() => Municipality, { nullable: true })
  municipality?: Relation<Municipality>;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @HideField() // privado: lo expone UsersResolver según user-privacy
  latitude?: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @HideField() // privado: lo expone UsersResolver según user-privacy
  longitude?: number;

  @ApiProperty({
    description: 'Indica si la cuenta del usuario está verificada',
    example: true,
  })
  @Column({ name: 'is_verified', type: 'boolean', default: false })
  @Field(() => Boolean)
  isVerified: boolean;

  @ApiProperty({
    description: 'Estado de la solicitud de verificación',
    enum: VerificationStatus,
  })
  @Column({
    name: 'verification_status',
    type: 'enum',
    enum: VerificationStatus,
    default: VerificationStatus.UNVERIFIED,
  })
  @Field(() => VerificationStatus)
  verificationStatus: VerificationStatus;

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
    name: 'role_id',
    type: 'integer',
    nullable: false,
  })
  @Field(() => Number)
  roleId: number;

  @ApiProperty({ description: 'Rol asignado al usuario', type: () => Role })
  @ManyToOne(() => Role, (role) => role.users, {
    nullable: false,
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'role_id' })
  @Field(() => Role)
  role: Role;

  @Column({
    name: 'ban_type',
    type: 'enum',
    enum: BanStatus,
    default: BanStatus.ACTIVE,
  })
  @Field(() => BanStatus)
  banType: BanStatus;

  @Column({ name: 'ban_until', type: 'timestamp', nullable: true })
  @HideField() // privado: lo expone UsersResolver según user-privacy
  banUntil?: Date;

  @Column({ name: 'ban_reason', type: 'text', nullable: true })
  @HideField() // privado: lo expone UsersResolver según user-privacy
  banReason?: string;

  @ApiProperty({ description: 'Fecha de creación del registro' })
  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @ApiProperty({ description: 'Fecha de última actualización del registro' })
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

  @OneToMany(() => UserAddress, (address) => address.user)
  @Field(() => [UserAddress], { nullable: 'items' })
  addresses?: UserAddress[];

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
