import { InputType, Field } from '@nestjs/graphql';
import { IsNotEmpty, IsString } from 'class-validator';

@InputType()
export class MessageFileInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  url: string;

  /** Tipo MIME del archivo (ej. "image/png", "video/mp4", "application/pdf"). */
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  type: string;
}
