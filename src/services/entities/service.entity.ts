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
  ManyToMany,
  JoinTable,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Booking } from '../../bookings/entities/booking.entity';
import { ServiceSchedule } from './service-schedule.entity';
import { ServiceAttributeValue } from './service-attribute-value.entity';
import { ProfessionalCoverage } from '../../users/entities/professional-coverage.entity';
import { Work } from '../../works/entities/work.entity';

@Entity({ name: 'services' })
@ObjectType()
export class Service {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  /** Oficio al que pertenece el servicio (define sus atributos). */
  @Column({ name: 'work_id', type: 'bigint', nullable: true })
  @HideField()
  workId?: number;

  @Column({ type: 'varchar', length: 255 })
  @Field(() => String)
  title: string;

  @Column({ type: 'text' })
  @Field(() => String)
  description: string;

  @Column({ name: 'icon_url', type: 'varchar', length: 512, nullable: true })
  @Field(() => String, { nullable: true })
  iconUrl?: string;

  @Column({ type: 'varchar', length: 512, nullable: true })
  @Field(() => String, { nullable: true })
  photo?: string;

  @Column({ name: 'price_type', type: 'varchar', length: 50 })
  @Field(() => String)
  priceType: string;

  @Column({ name: 'base_price', type: 'decimal', precision: 10, scale: 2, nullable: true })
  @Field(() => Float, { nullable: true })
  basePrice?: number;

  @Column({ type: 'varchar', length: 3, default: 'NIO' })
  @Field(() => String)
  currency: string;

  // ─── Promoción (precio temporal) ───────────────────────────────────────────
  @Column({ name: 'promo_enabled', type: 'boolean', default: false })
  @Field(() => Boolean)
  promoEnabled: boolean;

  @Column({ name: 'promo_price', type: 'decimal', precision: 10, scale: 2, nullable: true })
  @Field(() => Float, { nullable: true })
  promoPrice?: number;

  @Column({ name: 'promo_start_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  promoStartAt?: Date;

  @Column({ name: 'promo_end_at', type: 'timestamp', nullable: true })
  @Field(() => Date, { nullable: true })
  promoEndAt?: Date;

  /** Marca de cuándo se notificó por última vez esta promo a los seguidores
   *  (idempotencia: evita reenviar si el pro apaga/enciende la promo). */
  @Column({ name: 'promo_notified_at', type: 'timestamp', nullable: true })
  @HideField()
  promoNotifiedAt?: Date | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  @Field(() => Boolean)
  isActive: boolean;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @ManyToOne(() => User, (user) => user.services, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;

  @OneToMany(() => Booking, (booking) => booking.service)
  bookings?: Booking[];

  @ManyToOne(() => Work, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'work_id' })
  @Field(() => Work, { nullable: true })
  work?: Work;

  @OneToMany(() => ServiceSchedule, (schedule) => schedule.service, {
    cascade: true,
  })
  @Field(() => [ServiceSchedule], { nullable: 'items' })
  schedules?: ServiceSchedule[];

  /** Valores de los atributos del oficio para este servicio. */
  @OneToMany(() => ServiceAttributeValue, (v) => v.service, { cascade: true })
  @Field(() => [ServiceAttributeValue], { nullable: 'items' })
  attributeValues?: ServiceAttributeValue[];

  /**
   * Zonas (de la cobertura del profesional) donde aplica este servicio.
   * Vacío = aplica a toda la cobertura del profesional.
   */
  @ManyToMany(() => ProfessionalCoverage)
  @JoinTable({
    name: 'service_coverages',
    joinColumn: { name: 'service_id', referencedColumnName: 'id' },
    inverseJoinColumn: { name: 'coverage_id', referencedColumnName: 'id' },
  })
  @Field(() => [ProfessionalCoverage], { nullable: 'items' })
  coverages?: ProfessionalCoverage[];
}
