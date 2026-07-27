import { ObjectType, Field, HideField } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * Favorito de un cliente: un servicio O un profesional (exactamente uno de los
 * dos ids). Únicos por par usuario+objetivo (índices en la migración).
 */
@Entity({ name: 'user_favorites' })
@ObjectType()
@Index(['userId'])
export class UserFavorite {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'user_id', type: 'bigint' })
  @HideField()
  userId: number;

  @Column({ name: 'service_id', type: 'bigint', nullable: true })
  @HideField()
  serviceId?: number | null;

  @Column({ name: 'professional_id', type: 'bigint', nullable: true })
  @HideField()
  professionalId?: number | null;

  @CreateDateColumn({ name: 'created_at' })
  @Field(() => Date)
  createdAt: Date;
}
