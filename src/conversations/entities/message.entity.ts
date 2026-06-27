import { ObjectType, Field, HideField, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Conversation } from './conversation.entity';
import { MessageFile } from './message-file.entity';
import { MessageType, OfferStatus } from '../../../utils/enums';

@Entity({ name: 'messages' })
@ObjectType()
export class Message {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'conversation_id', type: 'bigint' })
  @HideField()
  conversationId: number;

  @Column({ name: 'sender_id', type: 'bigint' })
  @HideField()
  senderId: number;

  @Column({ type: 'enum', enum: MessageType, default: MessageType.TEXT })
  @Field(() => MessageType)
  type: MessageType;

  @Column({ name: 'message_text', type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  messageText?: string;

  @Column({
    name: 'offer_amount',
    type: 'decimal',
    precision: 10,
    scale: 2,
    nullable: true,
  })
  @Field(() => Float, { nullable: true })
  offerAmount?: number;

  @Column({
    name: 'offer_currency',
    type: 'varchar',
    length: 3,
    default: 'NIO',
    nullable: true,
  })
  @Field(() => String, { nullable: true })
  offerCurrency?: string;

  @Column({
    name: 'offer_status',
    type: 'enum',
    enum: OfferStatus,
    nullable: true,
  })
  @Field(() => OfferStatus, { nullable: true })
  offerStatus?: OfferStatus;

  @Column({ name: 'is_read', type: 'boolean', default: false })
  @Field(() => Boolean)
  isRead: boolean;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @ManyToOne(() => Conversation, (conversation) => conversation.messages, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'conversation_id' })
  @Field(() => Conversation)
  conversation: Conversation;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'sender_id' })
  @Field(() => User)
  sender: User;

  @OneToMany(() => MessageFile, (file) => file.message)
  @Field(() => [MessageFile], { nullable: 'items' })
  files?: MessageFile[];
}
