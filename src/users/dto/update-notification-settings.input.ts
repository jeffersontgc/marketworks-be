import { InputType, Field } from '@nestjs/graphql';
import { IsBoolean, IsOptional } from 'class-validator';

/** Actualización parcial de las preferencias de notificación del usuario. */
@InputType()
export class UpdateNotificationSettingsInput {
  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  allowMessages?: boolean;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  allowReviews?: boolean;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  allowServices?: boolean;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  allowPromos?: boolean;

  @IsOptional()
  @IsBoolean()
  @Field(() => Boolean, { nullable: true })
  allowFollows?: boolean;
}
