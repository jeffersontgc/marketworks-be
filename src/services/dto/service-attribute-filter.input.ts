import { InputType, Field } from '@nestjs/graphql';
import { IsArray, IsNotEmpty, IsString } from 'class-validator';

/**
 * Filtro facetado del cliente: un servicio coincide si, para el atributo `key`,
 * alguno de sus `optionValues` está entre los `values` pedidos (OR dentro del
 * filtro; AND entre filtros distintos).
 */
@InputType()
export class ServiceAttributeFilterInput {
  @IsNotEmpty()
  @IsString()
  @Field(() => String)
  key: string;

  @IsArray()
  @IsString({ each: true })
  @Field(() => [String])
  values: string[];
}
