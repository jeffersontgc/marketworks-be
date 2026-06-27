import { ObjectType, Field, HideField } from '@nestjs/graphql';
import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Relation } from 'typeorm';
import { City } from '../../cities/entities/city.entity';

@Entity({ name: 'municipalities' })
@ObjectType()
export class Municipality {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ type: 'varchar', length: 100 })
  @Field(() => String)
  name: string;

  @Column({ name: 'city_id', type: 'bigint' })
  @HideField()
  cityId: number;

  @ManyToOne(() => City, (city) => city.municipalities, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'city_id' })
  @Field(() => City)
  city: Relation<City>;
}
