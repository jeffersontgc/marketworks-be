import { ObjectType, Field, HideField } from '@nestjs/graphql';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  OneToMany,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { WorkAttribute } from './work-attribute.entity';

@Entity({ name: 'works' })
@ObjectType()
export class Work {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  @Field(() => String)
  name: string;

  @Column({ type: 'text', nullable: true })
  @Field(() => String, { nullable: true })
  description?: string;

  @Column({ name: 'icon_url', type: 'varchar', length: 512, nullable: true })
  @Field(() => String, { nullable: true })
  iconUrl?: string;

  @CreateDateColumn({ name: 'createdAt', type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatedAt', type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deletedAt', type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;

  @OneToMany(() => User, (user) => user.workType)
  users?: User[];

  /** Atributos especializados de este oficio (formulario dinámico + filtros). */
  @OneToMany(() => WorkAttribute, (attr) => attr.work)
  @Field(() => [WorkAttribute], { nullable: 'items' })
  attributes?: WorkAttribute[];
}
