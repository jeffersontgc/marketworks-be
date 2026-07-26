import { ObjectType, Field, HideField } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  Unique,
} from 'typeorm';

/** Relación de seguimiento: un cliente (follower) sigue a un profesional. */
@Entity({ name: 'user_follows' })
@ObjectType()
@Unique('UQ_user_follows_pair', ['followerId', 'professionalId'])
@Index(['professionalId'])
export class UserFollow {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'follower_id', type: 'bigint' })
  @HideField()
  followerId: number;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @CreateDateColumn({ name: 'created_at' })
  @Field(() => Date)
  createdAt: Date;
}
