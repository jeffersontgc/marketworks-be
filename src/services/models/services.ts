import { ObjectType, Field, Int } from '@nestjs/graphql';
import { Service } from '../entities/service.entity';

@ObjectType()
export class ServicesPaginated {
  @Field(() => [Service])
  data: Service[];

  @Field(() => Int)
  total: number;

  @Field(() => Int, { nullable: true })
  currentPage: number | null;

  @Field(() => Int, { nullable: true })
  prevPage: number | null;

  @Field(() => Int, { nullable: true })
  nextPage: number | null;

  @Field(() => Int, { nullable: true })
  lastPage: number | null;

  /**
   * Profesionales distintos entre TODOS los resultados (no solo la página).
   * Lo llena la búsqueda `services`; las demás listas lo dejan nulo.
   */
  @Field(() => Int, { nullable: true })
  professionalsTotal?: number | null;
}
