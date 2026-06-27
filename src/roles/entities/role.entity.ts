import { ObjectType, Field } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';
import { Column, Entity, OneToMany, PrimaryGeneratedColumn } from 'typeorm';

import { User } from '../../users/entities/user.entity';
import { UserRole } from '../../utils/enums';

@Entity({ name: 'roles' })
@ObjectType()
export class Role {
  @PrimaryGeneratedColumn()
  id: number;

  @ApiProperty({ description: 'Identificador único UUID del rol', example: 'f3a47384-d113-49c3-a5f1-831818274772' })
  @Column({
    type: 'uuid',
    unique: true,
    default: () => 'gen_random_uuid()',
  })
  @Field(() => String)
  uuid: string;

  @ApiProperty({ description: 'Valor del enum para el rol del usuario', enum: UserRole, example: UserRole.CLIENT })
  @Column({
    type: 'enum',
    enum: UserRole,
    unique: true,
  })
  @Field(() => UserRole)
  value: UserRole;

  @ApiProperty({ description: 'Nombre descriptivo del rol', example: 'Client' })
  @Column({ type: 'varchar', length: 50 })
  @Field(() => String)
  name: string;

  @ApiProperty({ description: 'Estado del rol (activo/inactivo)', example: true })
  @Column({ type: 'boolean', default: true })
  @Field(() => Boolean)
  status: boolean;

  @OneToMany(() => User, (user) => user.role)
  users?: User[];
}
