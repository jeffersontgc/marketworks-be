import { ObjectType, Field } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';
import { SuccessResponse } from '../../utils/models/success';

/**
 * Respuesta de `contactProfessional`. Extiende `SuccessResponse` (mismo
 * `status` / `uuid` = conversación) para no romper a los clientes actuales.
 */
@ObjectType()
export class ContactProfessionalResponse extends SuccessResponse {
  @ApiProperty({
    description:
      'true si ya había una conversación abierta y se reutilizó (no se creó una nueva solicitud)',
  })
  @Field(() => Boolean)
  isExistingConversation: boolean;
}
