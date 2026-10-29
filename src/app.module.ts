import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { ThrottlerModule } from '@nestjs/throttler';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { join } from 'path';
import * as Joi from 'joi';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { DataSource } from 'typeorm';
const depthLimit = require('graphql-depth-limit');

import { createLoaders } from './common/loaders/rating.loader';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { DatabaseModule } from './database/database.module';
import config from './config';

// Importación de módulos de negocio
import { WorksModule } from './works/works.module';
import { UsersModule } from './users/users.module';
import { ServicesModule } from './services/services.module';
import { BookingsModule } from './bookings/bookings.module';
import { ConversationsModule } from './conversations/conversations.module';
import { NotificationsModule } from './notifications/notifications.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ViewsModule } from './views/views.module';
import { FavoritesModule } from './favorites/favorites.module';
import { SupportModule } from './support/support.module';
import { AuthModule } from './auth/auth.module';
import { CitiesModule } from './cities/cities.module';
import { MunicipalitiesModule } from './municipalities/municipalities.module';
import { FilesModule } from './files/files.module';
import { MetricsModule } from './metrics/metrics.module';
import { ExploreModule } from './explore/explore.module';
import { PromotionsModule } from './promotions/promotions.module';

@Module({
  imports: [
    // Variables de entorno globales con validación Joi
    ConfigModule.forRoot({
      isGlobal: true,
      load: [config],
      validationSchema: Joi.object({
        PORT: Joi.number().default(3000),
        POSTGRES_HOST: Joi.string().required(),
        POSTGRES_PORT: Joi.number().default(5432),
        POSTGRES_USER: Joi.string().required(),
        POSTGRES_PASSWORD: Joi.string().required(),
        POSTGRES_DB: Joi.string().required(),
        POSTGRES_SSL: Joi.boolean().default(false),
        JWT_SECRET: Joi.string().min(32).required(),
        JWT_ACCESS_EXPIRATION: Joi.string().default('15m'),
        JWT_REFRESH_SECRET: Joi.string().min(32).required(),
        JWT_REFRESH_EXPIRATION: Joi.string().default('7d'),
        GOOGLE_CLIENT_ID: Joi.string().allow('').default(''),
        GOOGLE_CLIENT_SECRET: Joi.string().allow('').default(''),
        GOOGLE_CALLBACK_URL: Joi.string().allow('').default(''),
        FRONTEND_URL: Joi.string().default('http://localhost:3001'),
        REDIS_HOST: Joi.string().default('localhost'),
        REDIS_PORT: Joi.number().default(6379),
        REDIS_PASSWORD: Joi.string().allow('').default(''),
      }),
    }),
    // GraphQL en modo code-first
    GraphQLModule.forRootAsync<ApolloDriverConfig>({
      driver: ApolloDriver,
      inject: [DataSource],
      useFactory: (dataSource: DataSource) => ({
        autoSchemaFile: join(process.cwd(), 'src/schema.graphql'),
        playground: process.env.GRAPHQL_PLAYGROUND === '1',
        introspection: process.env.GRAPHQL_PLAYGROUND === '1',
        validationRules: [depthLimit(7)],
        context: ({ req, res }) => ({
          req,
          res,
          loaders: createLoaders(dataSource),
        }),
      }),
    }),
    // Rate Limiting Global — Anti-DDoS / Anti-Brute Force
    // 3 perfiles: default (general) | auth (login/register) | strict (refresh)
    // Solo activo en producción: en desarrollo bloquea el flujo de QA.
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: 60_000, // ventana de 1 minuto
        limit: 100, // máx 100 requests por ventana (general)
        skipIf: () => process.env.NODE_ENV !== 'production',
      },
      {
        name: 'auth',
        ttl: 900_000, // ventana de 15 minutos
        limit: 30, // máx 30 intentos de login/registro por 15 min
        skipIf: () => process.env.NODE_ENV !== 'production',
      },
      {
        name: 'strict',
        ttl: 900_000, // ventana de 15 minutos
        limit: 15, // máx 15 refresh token requests por 15 min
        skipIf: () => process.env.NODE_ENV !== 'production',
      },
    ]),
    DatabaseModule,
    // Cola de trabajos (BullMQ sobre Redis) — fan-out de notificaciones por lotes
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        connection: {
          host: cfg.get<string>('config.redis.host'),
          port: cfg.get<number>('config.redis.port'),
          password: cfg.get<string>('config.redis.password') || undefined,
        },
      }),
    }),
    EventEmitterModule.forRoot({
      wildcard: true,
      delimiter: '.',
      maxListeners: 20,
    }),
    // Métricas Prometheus → Grafana
    MetricsModule,
    // Módulos del negocio
    AuthModule,
    CitiesModule,
    MunicipalitiesModule,
    WorksModule,
    ExploreModule,
    PromotionsModule,
    UsersModule,
    ServicesModule,
    BookingsModule,
    ConversationsModule,
    NotificationsModule,
    SubscriptionsModule,
    AnalyticsModule,
    ViewsModule,
    FavoritesModule,
    SupportModule,
    FilesModule,
  ],
  controllers: [AppController],
  // Sin ThrottlerGuard global: el rate limiting se aplica de forma explícita
  // solo en los endpoints/mutations de autenticación (login y register).
  providers: [AppService],
})
export class AppModule {}
