# Arquitectura General

## Stack Tecnológico

| Capa | Tecnología | Versión | Rol |
|---|---|---|---|
| **Framework** | NestJS | 11.x | Framework principal del backend |
| **Runtime** | Node.js + TypeScript | 5.7.x | Lenguaje y tipado estático |
| **API REST** | NestJS Controllers | — | Endpoints HTTP documentados con Swagger |
| **API GraphQL** | Apollo Server v5 + NestJS | `@apollo/server ^5.5.1` + `@as-integrations/express5`; `@nestjs/apollo 13.x` | API principal para el frontend |
| **Tiempo real** | socket.io | `@nestjs/websockets` + `@nestjs/platform-socket.io` | Mensajería en vivo (namespace `/conversations`) |
| **ORM** | TypeORM | 1.x | Mapeo objeto-relacional |
| **Base de datos** | PostgreSQL | — | Base de datos principal |
| **Cache / Queue** | Redis + BullMQ | — | Cache de sesiones y colas de tareas |
| **Autenticación** | JWT + Passport.js | — | Access token + Refresh token en cookie |
| **OAuth2** | Google OAuth 2.0 | — | Login social con Google |
| **Pagos** | Stripe | — | Gestión de suscripciones |
| **Almacenamiento** | AWS S3 | — | Subida de archivos e imágenes |
| **Monitoreo** | Prometheus + Grafana | — | Métricas y dashboards |
| **Error Tracking** | Sentry | — | Monitoreo de errores en producción |
| **Validación** | class-validator + class-transformer | — | Validación de DTOs |
| **Seguridad** | Helmet + @nestjs/throttler | — | Headers HTTP y rate limiting |

---

## Diagrama de Módulos

```
┌─────────────────────────────────────────────────────────────────┐
│                        AppModule (raíz)                         │
│                                                                 │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │ ConfigModule│  │GraphQLModule │  │  ThrottlerModule     │  │
│  │  (global)   │  │(Apollo v5)   │  │(3 perfiles, no global)│  │
│  └─────────────┘  └──────────────┘  └──────────────────────┘  │
│                                                                 │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │DatabaseModule│  │EventEmitter  │  │  MetricsModule       │  │
│  │(TypeORM+PG)  │  │   Module     │  │  (Prometheus)        │  │
│  └─────────────┘  └──────────────┘  └──────────────────────┘  │
│                                                                 │
│  ┌──────────────────── Módulos de Negocio ──────────────────┐  │
│  │                                                          │  │
│  │  AuthModule ──────────────────── UsersModule             │  │
│  │  WorksModule ─────────────────── ServicesModule          │  │
│  │  BookingsModule ──────────────── ConversationsModule     │  │
│  │  NotificationsModule ─────────── SubscriptionsModule     │  │
│  │  AnalyticsModule ─────────────── FilesModule             │  │
│  │  CitiesModule ────────────────── MunicipalitiesModule    │  │
│  │  RolesModule                                             │  │
│  └──────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Flujo de una Petición REST

```
Cliente HTTP
    │
    ▼
main.ts
  ├── Body Size Limit (1MB)
  ├── Cookie Parser
  ├── Helmet (headers seguridad)
  ├── CORS (whitelist de orígenes)
  └── ValidationPipe (DTO whitelist)
    │
    ▼
Controller (@Get / @Post / ...)
    │
    ├── @Throttle (solo en endpoints de auth: login/register/refresh — NO hay ThrottlerGuard global)
    ├── Guard (@UseGuards: JwtAuthGuard, GoogleAuthGuard)
    ├── Interceptor (HttpMetricsInterceptor → Prometheus)
    └── Service (lógica de negocio)
          │
          ▼
      Repository (TypeORM → PostgreSQL)
```

## Flujo de una Petición GraphQL

```
Cliente GraphQL
    │
    ▼
Apollo Server (/graphql)
  ├── Depth Limit (máx 7 niveles)
  ├── Introspection (solo si GRAPHQL_PLAYGROUND=1)
  └── Playground (solo si GRAPHQL_PLAYGROUND=1)
    │
    ▼
Resolver (@Query / @Mutation)
    │
    ├── Guard (@UseGuards: GqlAuthGuard)
    └── Service (lógica de negocio)
          │
          ▼
      Repository (TypeORM → PostgreSQL)
```

---

## Patrón de Carpetas por Módulo

Cada módulo de negocio sigue la misma convención:

```
src/<modulo>/
├── <modulo>.module.ts       # Definición del módulo NestJS
├── dto/                     # Data Transfer Objects (input/args)
├── entities/                # Entidades TypeORM (tablas de BD)
├── models/                  # Tipos de respuesta GraphQL (@ObjectType)
├── resolvers/               # Resolvers GraphQL (@Resolver)
├── services/                # Lógica de negocio (@Injectable)
└── tests/                   # Tests unitarios/e2e
```

> **Excepción**: `auth` también tiene `guards/`, `strategies/`, `decorators/` e `interceptors/`.
> **Excepción**: `files` tiene `controllers/` en lugar de `resolvers/` (solo REST).
