import { ObjectType, Field, HideField, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Conversation } from '../../conversations/entities/conversation.entity';
import {
  SupportTicketStatus,
  SupportTicketCategory,
} from '../../utils/enums';

/**
 * Ticket de soporte: solicitud de ayuda de un cliente o profesional. La
 * respuesta se conversa en un chat tipo SUPPORT ligado al ticket. `isPro`
 * congela si el solicitante era Pro al crearlo → prioridad en la cola.
 */
@Entity({ name: 'support_tickets' })
@ObjectType()
@Index(['status'])
@Index(['userId'])
export class SupportTicket {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'user_id', type: 'bigint' })
  @HideField()
  userId: number;

  @Column({ type: 'varchar', length: 255 })
  @Field(() => String)
  title: string;

  @Column({ type: 'text' })
  @Field(() => String)
  reason: string;

  @Column({
    type: 'enum',
    enum: SupportTicketCategory,
    default: SupportTicketCategory.OTHER,
  })
  @Field(() => SupportTicketCategory)
  category: SupportTicketCategory;

  @Column({
    type: 'enum',
    enum: SupportTicketStatus,
    default: SupportTicketStatus.OPEN,
  })
  @Field(() => SupportTicketStatus)
  status: SupportTicketStatus;

  /** Soporte prioritario del plan Pro: sube al tope de la cola. */
  @Column({ name: 'is_pro', type: 'boolean', default: false })
  @Field(() => Boolean)
  isPro: boolean;

  @Column({ name: 'assigned_to_id', type: 'bigint', nullable: true })
  @HideField()
  assignedToId?: number | null;

  @Column({ name: 'conversation_id', type: 'bigint', nullable: true })
  @HideField()
  conversationId?: number | null;

  /** Métrica: primera respuesta del agente. */
  @Column({ name: 'first_response_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  firstResponseAt?: Date | null;

  @Column({ name: 'resolved_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  resolvedAt?: Date | null;

  /** Calificación del usuario al cerrar (1-5). */
  @Column({ type: 'integer', nullable: true })
  @Field(() => Int, { nullable: true })
  rating?: number | null;

  @CreateDateColumn({ name: 'created_at' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  @Field(() => User)
  user: User;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'assigned_to_id' })
  @Field(() => User, { nullable: true })
  assignedTo?: User | null;

  @ManyToOne(() => Conversation, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'conversation_id' })
  @Field(() => Conversation, { nullable: true })
  conversation?: Conversation | null;
}
