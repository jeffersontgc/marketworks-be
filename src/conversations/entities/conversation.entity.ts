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
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { Message } from './message.entity';
import { ConversationType } from '../../utils/enums';

@Entity({ name: 'conversations' })
@ObjectType()
export class Conversation {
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

  /** Nulo en conversaciones de SOPORTE (no están ligadas a un servicio). */
  @Column({ name: 'booking_id', type: 'bigint', unique: true, nullable: true })
  @HideField()
  bookingId?: number | null;

  /** SERVICE (chat de un trabajo) o SUPPORT (chat con soporte al cliente). */
  @Column({ type: 'enum', enum: ConversationType, default: ConversationType.SERVICE })
  @Field(() => ConversationType)
  type: ConversationType;

  @Column({ name: 'is_closed', type: 'boolean', default: false })
  @Field(() => Boolean)
  isClosed: boolean;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @ManyToOne(() => User, (user) => user.clientConversations, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'client_id' })
  @Field(() => User)
  client: User;

  @ManyToOne(() => User, (user) => user.professionalConversations, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;

  @OneToOne(() => Booking, (booking) => booking.conversation, {
    onDelete: 'CASCADE',
    nullable: true,
  })
  @JoinColumn({ name: 'booking_id' })
  @Field(() => Booking, { nullable: true })
  booking?: Booking | null;

  /** Relación ORM. En GraphQL el historial se expone paginado: `messagePage`. */
  @OneToMany(() => Message, (message) => message.conversation)
  @HideField()
  messages?: Message[];

  // ─── Campos calculados para la lista de conversaciones ───────────────────────

  /** Vista previa del último mensaje (texto, "[Oferta]" o "[Archivo]"). */
  @Field(() => String, { nullable: true })
  lastMessagePreview?: string;

  /** Fecha del último mensaje. */
  @Field(() => Date, { nullable: true })
  lastMessageAt?: Date;

  /** True si el último mensaje lo envió el usuario consultante. */
  @Field(() => Boolean, { nullable: true })
  lastMessageMine?: boolean;

  /** True si el último mensaje fue leído (relevante cuando es mío). */
  @Field(() => Boolean, { nullable: true })
  lastMessageRead?: boolean;

  /** Mensajes sin leer en esta conversación para el usuario consultante. */
  @Field(() => Int)
  unreadCount?: number;
}
