import { ObjectType, Field, HideField, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';
import { BookingStatus } from '../../utils/enums';
import { Conversation } from '../../conversations/entities/conversation.entity';
import { Review } from './review.entity';
import { UserReport } from './user-report.entity';

@Entity({ name: 'bookings' })
@ObjectType()
export class Booking {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'client_id', type: 'bigint' })
  @HideField()
  clientId: number;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ name: 'service_id', type: 'bigint', nullable: true })
  @HideField()
  serviceId?: number;

  @Column({ type: 'varchar', length: 255 })
  @Field(() => String)
  title: string;

  @Column({ type: 'enum', enum: BookingStatus, default: BookingStatus.PENDING })
  @Field(() => BookingStatus)
  status: BookingStatus;

  @Column({ type: 'text' })
  @Field(() => String)
  description: string;

  @Column({ name: 'scheduled_at', type: 'timestamp' })
  @Field(() => Date)
  scheduledAt: Date;

  @Column({ type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  address?: string;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @Field(() => Float, { nullable: true })
  latitude?: number;

  @Column({ type: 'decimal', precision: 10, scale: 7, nullable: true })
  @Field(() => Float, { nullable: true })
  longitude?: number;

  @Column({
    name: 'total_price',
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  @Field(() => Float, { nullable: true })
  totalPrice?: number;

  /**
   * PIN de inicio (4 dígitos). Lo ve el cliente y lo ingresa el profesional al
   * llegar para pasar la reserva a "en progreso". Se genera al aceptar la oferta.
   */
  @Column({ name: 'start_pin', type: 'varchar', length: 6, nullable: true })
  @Field(() => String, { nullable: true })
  startPin?: string;

  @Column({ name: 'started_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  startedAt?: Date;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  // Relaciones
  @ManyToOne(() => User, (user) => user.clientBookings, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'client_id' })
  @Field(() => User)
  client: User;

  @ManyToOne(() => User, (user) => user.professionalBookings, {
    onDelete: 'RESTRICT',
  })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;

  @ManyToOne(() => Service, (service) => service.bookings, {
    onDelete: 'SET NULL',
    nullable: true,
  })
  @JoinColumn({ name: 'service_id' })
  @Field(() => Service, { nullable: true })
  service?: Service;

  @OneToOne(() => Conversation, (conversation) => conversation.booking)
  @Field(() => Conversation, { nullable: true })
  conversation?: Conversation;

  @OneToOne(() => Review, (review) => review.booking)
  @Field(() => Review, { nullable: true })
  review?: Review;

  @OneToMany(() => UserReport, (report) => report.booking)
  reports?: UserReport[];
}
