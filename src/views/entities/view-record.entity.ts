import { ObjectType, Field, HideField, Int } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import { ViewType } from '../../utils/enums';

/**
 * Registro de vistas (desnormalizado). Una fila por (viewer, objetivo): guarda
 * los datos del cliente que vio al momento de la vista y un contador. `createdAt`
 * = primera vista, `updatedAt` = última vista. Objetivo = perfil del profesional
 * (type=PROFILE) o un servicio suyo (type=SERVICE, con serviceId).
 */
@Entity({ name: 'view_records' })
@ObjectType()
@Index(['professionalId', 'type'])
@Index(['serviceId'])
export class ViewRecord {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ type: 'enum', enum: ViewType })
  @Field(() => ViewType)
  type: ViewType;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ name: 'service_id', type: 'bigint', nullable: true })
  @HideField()
  serviceId?: number | null;

  @Column({ name: 'viewer_id', type: 'bigint' })
  @HideField()
  viewerId: number;

  // ── Datos desnormalizados del cliente que vio ──────────────────────────────
  @Column({ name: 'viewer_firstname', type: 'varchar', length: 255 })
  @Field(() => String)
  viewerFirstname: string;

  @Column({ name: 'viewer_lastname', type: 'varchar', length: 255 })
  @Field(() => String)
  viewerLastname: string;

  @Column({ name: 'viewer_picture_profile', type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  viewerPictureProfile?: string | null;

  @Column({ name: 'viewer_city_id', type: 'bigint', nullable: true })
  @HideField()
  viewerCityId?: number | null;

  @Column({ name: 'viewer_city_name', type: 'varchar', length: 255, nullable: true })
  @Field(() => String, { nullable: true })
  viewerCityName?: string | null;

  @Column({ name: 'view_count', type: 'integer', default: 1 })
  @Field(() => Int)
  viewCount: number;

  @CreateDateColumn({ name: 'created_at' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  @Field(() => Date)
  updatedAt: Date;
}
