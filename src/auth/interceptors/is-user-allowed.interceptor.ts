import { GqlExecutionContext } from '@nestjs/graphql';
import { HttpException, HttpStatus } from '@nestjs/common';
import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';

@Injectable()
export class IsUserAllowed implements NestInterceptor {
  async intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Promise<Observable<any>> {
    const ctx = GqlExecutionContext.create(context);
    const { req } = ctx.getContext();

    if (!req || !req.user) {
      throw new HttpException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }

    // Extraer la primera variable que contenga un identificador de usuario
    const variables = req.body?.variables || {};
    const firstKey = Object.keys(variables)[0];
    const targetObj = firstKey ? variables[firstKey] : {};

    const requestUserId = targetObj?.uuid || targetObj?.id || targetObj?._id || variables.uuid || variables.id || variables._id;

    try {
      if (req.user.uuid === requestUserId || req.user.id?.toString() === requestUserId?.toString()) {
        return next.handle();
      } else {
        throw new HttpException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
      }
    } catch (err) {
      throw new HttpException('UNAUTHORIZED', HttpStatus.UNAUTHORIZED);
    }
  }
}
