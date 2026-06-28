import { ObjectType, Field, HideField } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
} from 'typeorm';
import { Service } from './service.entity';
import { DayOfWeek } from '../../utils/enums';

@Entity({ name: 'service_schedules' })
@Unique('uq_service_schedule_day', ['serviceId', 'dayOfWeek'])
@ObjectType()
export class ServiceSchedule {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ name: 'service_id', type: 'bigint' })
  @HideField()
  serviceId: number;

  @Column({ name: 'day_of_week', type: 'enum', enum: DayOfWeek })
  @Field(() => DayOfWeek)
  dayOfWeek: DayOfWeek;

  @Column({ type: 'boolean', default: false })
  @Field(() => Boolean)
  enabled: boolean;

  /** Hora de inicio en formato 24h "HH:mm" (ej. "08:00"). */
  @Column({ name: 'start_time', type: 'varchar', length: 5, nullable: true })
  @Field(() => String, { nullable: true })
  startTime?: string;

  /** Hora de fin en formato 24h "HH:mm" (ej. "17:00"). */
  @Column({ name: 'end_time', type: 'varchar', length: 5, nullable: true })
  @Field(() => String, { nullable: true })
  endTime?: string;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => Service, (service) => service.schedules, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'service_id' })
  service: Service;
}
