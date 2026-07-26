import { ObjectType, Field, HideField } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.entity';

@Entity({ name: 'user_notification_settings' })
@ObjectType()
export class UserNotificationSetting {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'user_id', type: 'bigint', unique: true })
  @HideField()
  userId: number;

  @Column({ name: 'allow_messages', type: 'boolean', default: true })
  @Field(() => Boolean)
  allowMessages: boolean;

  @Column({ name: 'allow_reviews', type: 'boolean', default: true })
  @Field(() => Boolean)
  allowReviews: boolean;

  @Column({ name: 'allow_services', type: 'boolean', default: true })
  @Field(() => Boolean)
  allowServices: boolean;

  @Column({ name: 'allow_promos', type: 'boolean', default: true })
  @Field(() => Boolean)
  allowPromos: boolean;

  @Column({ name: 'allow_follows', type: 'boolean', default: true })
  @Field(() => Boolean)
  allowFollows: boolean;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @OneToOne(() => User, (user) => user.notificationSettings, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}
