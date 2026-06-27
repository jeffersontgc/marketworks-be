import { ObjectType, Field, HideField } from '@nestjs/graphql';
import { Entity, PrimaryGeneratedColumn, Column, OneToMany, Relation } from 'typeorm';
import { Municipality } from '../../municipalities/entities/municipality.entity';

@Entity({ name: 'cities' })
@ObjectType()
export class City {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ type: 'varchar', length: 100, unique: true })
  @Field(() => String)
  name: string;

  @OneToMany(() => Municipality, (municipality) => municipality.city)
  @Field(() => [Municipality], { nullable: 'items' })
  municipalities?: Relation<Municipality[]>;
}
