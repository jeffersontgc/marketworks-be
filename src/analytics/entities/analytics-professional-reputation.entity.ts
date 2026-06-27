import { ObjectType, Field, HideField, Int, Float } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Service } from '../../services/entities/service.entity';

@Entity({ name: 'analytics_professional_reputation' })
@ObjectType()
export class AnalyticsProfessionalReputation {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ name: 'professional_id', type: 'bigint' })
  @HideField()
  professionalId: number;

  @Column({ name: 'avg_rating', type: 'decimal', precision: 3, scale: 2, default: 0 })
  @Field(() => Float)
  avgRating: number;

  @Column({ name: 'total_reviews_count', type: 'integer', default: 0 })
  @Field(() => Int)
  totalReviewsCount: number;

  @Column({ name: 'five_star_count', type: 'integer', default: 0 })
  @Field(() => Int)
  fiveStarCount: number;

  @Column({ name: 'most_profitable_service_id', type: 'bigint', nullable: true })
  @HideField()
  mostProfitableServiceId?: number;

  @Column({ name: 'most_profitable_service_name', type: 'varchar', length: 255, nullable: true })
  @Field(() => String, { nullable: true })
  mostProfitableServiceName?: string;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'professional_id' })
  @Field(() => User)
  professional: User;

  @ManyToOne(() => Service, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'most_profitable_service_id' })
  @Field(() => Service, { nullable: true })
  mostProfitableService?: Service;
}
