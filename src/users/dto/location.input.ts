import { InputType, Field, Float } from '@nestjs/graphql';
import { IsLatitude, IsLongitude } from 'class-validator';

@InputType()
export class LocationInput {
  @IsLatitude()
  @Field(() => Float)
  latitude: number;

  @IsLongitude()
  @Field(() => Float)
  longitude: number;
}
