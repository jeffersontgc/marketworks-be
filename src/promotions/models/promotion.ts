import { ObjectType, Field, Float, Int } from '@nestjs/graphql';
import { Service } from '../../services/entities/service.entity';

/** Servicio con promoción vigente, listo para la pestaña Promociones. */
@ObjectType()
export class Promotion {
  /** Trae `basePrice`, `effectivePrice`, `promoEndAt`, foto y profesional. */
  @Field(() => Service)
  service: Service;

  /** Descuento redondeado (30 = −30%). */
  @Field(() => Int)
  discountPercent: number;

  /** Distancia desde el punto del cliente (km, un decimal); null si no se envió. */
  @Field(() => Float, { nullable: true })
  distanceKm: number | null;
}
