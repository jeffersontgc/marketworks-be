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
  Index,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { NotificationType } from '../../../utils/enums';

@Entity({ name: 'notifications' })
@Index('idx_notifications_unread', ['userId', 'isRead'])
@ObjectType()
export class Notification {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'user_id', type: 'bigint' })
  @HideField()
  userId: number;

  @Column({ type: 'enum', enum: NotificationType })
  @Field(() => NotificationType)
  type: NotificationType;

  @Column({ type: 'varchar', length: 255 })
  @Field(() => String)
  title: string;

  @Column({ type: 'text' })
  @Field(() => String)
  description: string;

  @Column({ name: 'redirect_uuid', type: 'uuid', nullable: true })
  @Field(() => String, { nullable: true })
  redirectUuid?: string;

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

  @ManyToOne(() => User, (user) => user.notifications, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  @Field(() => User)
  user: User;
}
