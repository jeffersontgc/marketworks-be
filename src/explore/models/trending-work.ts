import { ObjectType, Field, Int } from '@nestjs/graphql';
import { Work } from '../../works/entities/work.entity';

/** Oficio que crece esta semana frente a la anterior. */
@ObjectType()
export class TrendingWork {
  @Field(() => Work)
  work: Work;

  /** Crecimiento de la actividad (reservas + visitas), en %. */
  @Field(() => Int)
  growthPercent: number;
}
