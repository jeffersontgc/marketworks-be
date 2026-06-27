import { ObjectType, Field } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';
import { User } from '../../users/entities/user.entity';

@ObjectType()
export class AuthResponse {
  @ApiProperty({
    description: 'JWT Access Token de corta duración',
  })
  @Field(() => String)
  accessToken: string;

  @ApiProperty({
    description: 'Información del usuario autenticado',
    type: () => User,
  })
  @Field(() => User)
  user: User;
}
