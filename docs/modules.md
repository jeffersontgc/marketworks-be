# Módulos del Proyecto

Descripción detallada de cada módulo NestJS, su responsabilidad y sus dependencias.

---

## AuthModule `src/auth/`

**Responsabilidad**: Todo el ciclo de autenticación y autorización.

### Componentes

| Archivo | Tipo | Descripción |
|---|---|---|
| `auth.service.ts` | Service | Lógica de registro, login, refresh y OAuth |
| `auth.controller.ts` | Controller (REST) | Endpoints REST documentados en Swagger |
| `auth.resolver.ts` | Resolver (GraphQL) | Mutations: `register`, `login`, `logout`, `refreshToken`. Query: `me` |
| `strategies/jwt.strategy.ts` | Strategy | Valida el Bearer Token en requests |
| `strategies/google.strategy.ts` | Strategy | Maneja el flujo OAuth 2.0 con Google |
| `guards/jwt-auth.guard.ts` | Guard | Protege endpoints REST con JWT |
| `guards/gql-auth.guard.ts` | Guard | Protege resolvers GraphQL con JWT |
| `guards/google-auth.guard.ts` | Guard | Inicia el flujo OAuth de Google |
| `guards/roles.guard.ts` | Guard | Control de acceso por rol de usuario |
| `decorators/current-user.decorator.ts` | Decorator | Extrae el usuario del contexto GraphQL |
| `decorators/current-user-rest.decorator.ts` | Decorator | Extrae el usuario del contexto HTTP |
| `interceptors/update-tokens.interceptor.ts` | Interceptor | Renueva tokens automáticamente |
| `interceptors/is-user-allowed.interceptor.ts` | Interceptor | Verifica permisos antes de continuar |
| `dto/login.input.ts` | DTO | Input de login: `email`, `password` |
| `dto/register.input.ts` | DTO | Input de registro: `firstname`, `lastname`, `email`, `password`, `phone?` |
| `models/auth-response.model.ts` | Model | Respuesta: `accessToken`, `user` |

### Dependencias externas
- `UsersModule` (para buscar/crear usuarios)
- `JwtModule` (firma y verificación de tokens)
- `PassportModule`
- `TypeOrmModule` → `User`, `Role`

---

## UsersModule `src/users/`

**Responsabilidad**: CRUD completo de usuarios y gestión de perfiles.

### Entidades

| Entidad | Tabla | Descripción |
|---|---|---|
| `User` | `users` | Usuario principal del sistema |
| `UserDoc` | `user_docs` | Documentos de identidad del usuario |
| `ProfessionalCoverage` | `professional_coverages` | Zonas geográficas que cubre un profesional |
| `UserNotificationSetting` | `user_notification_settings` | Preferencias de notificación |
| `UserBlock` | `user_blocks` | Bloqueos entre usuarios |

### Campos clave de `User`

| Campo | Tipo | Descripción |
|---|---|---|
| `uuid` | UUID | Identificador público único |
| `firstname`, `lastname` | varchar | Nombre completo |
| `email` | varchar unique | Correo electrónico |
| `password` | varchar nullable | Hash bcrypt (nulo en usuarios Google) |
| `authProvider` | varchar | `'local'` o `'google'` |
| `googleId` | varchar nullable | ID de Google OAuth |
| `role` | → Role | Rol asignado al usuario |
| `banType` | enum | `ACTIVE` \| `TEMPORARY` \| `PERMANENT` |
| `isVerified` | boolean | Cuenta verificada |
| `pictureProfile` | varchar | URL de foto de perfil |

---

## WorksModule `src/works/`

**Responsabilidad**: Tipos de trabajo que los profesionales pueden ofrecer (plomería, electricidad, etc.).

---

## ServicesModule `src/services/`

**Responsabilidad**: Servicios publicados por profesionales. Un servicio es una oferta concreta de trabajo con precio, descripción y disponibilidad.

---

## BookingsModule `src/bookings/`

**Responsabilidad**: Gestión del ciclo completo de una reserva entre cliente y profesional.

### Entidades

| Entidad | Tabla | Descripción |
|---|---|---|
| `Booking` | `bookings` | Reserva entre cliente y profesional |
| `Review` | `reviews` | Reseña después de completar una reserva |
| `UserReport` | `user_reports` | Reporte de un usuario a otro |

### Estados de una reserva (`BookingStatus`)

```
PENDING → ACCEPTED → IN_PROGRESS → COMPLETED
                ↓
           CANCELLED
```

---

## ConversationsModule `src/conversations/`

**Responsabilidad**: Mensajería en tiempo real entre cliente y profesional, incluyendo ofertas negociables.

### Tipos de mensaje (`MessageType`)
- `TEXT` — Mensaje de texto libre
- `OFFER` — Oferta económica negociable

### Estados de una oferta (`OfferStatus`)
- `PENDING` → `ACCEPTED` / `REJECTED` / `COUNTERED`

---

## NotificationsModule `src/notifications/`

**Responsabilidad**: Notificaciones internas del sistema enviadas a los usuarios (nuevo mensaje, nueva reseña, nuevo servicio disponible).

### Tipos (`NotificationType`)
- `MESSAGE` — Nueva conversación o mensaje
- `REVIEW` — Nueva reseña recibida
- `SERVICE_NEW` — Nuevo servicio disponible en la zona

---

## SubscriptionsModule `src/subscriptions/`

**Responsabilidad**: Gestión de suscripciones premium vía Stripe para profesionales.

### Estados (`SubscriptionStatus`)
`incomplete` → `trialing` → `active` → `past_due` → `canceled` / `unpaid`

---

## AnalyticsModule `src/analytics/`

**Responsabilidad**: Métricas y estadísticas de uso del negocio (reservas por período, ingresos, usuarios activos, etc.).

---

## FilesModule `src/files/`

**Responsabilidad**: Subida y gestión de archivos hacia AWS S3. Solo REST (no GraphQL).

---

## CitiesModule / MunicipalitiesModule

**Responsabilidad**: Catálogo geográfico de ciudades y municipios. Solo lectura. Se usan para asignar ubicación a usuarios y servicios.

---

## RolesModule `src/roles/`

**Responsabilidad**: Roles del sistema. Tabla estática seedeada en la BD.

| Valor (`UserRole`) | Descripción |
|---|---|
| `ADMIN` | Administrador del sistema |
| `PROFESSIONAL` | Profesional que ofrece servicios |
| `CLIENT` | Cliente que contrata servicios |

---

## MetricsModule `src/metrics/`

**Responsabilidad**: Exposición de métricas en formato Prometheus para Grafana.

| Métrica | Tipo | Descripción |
|---|---|---|
| `mw_http_request_duration_seconds` | Histogram | Latencia de requests HTTP |
| `mw_http_requests_total` | Counter | Total de requests por método/ruta/status |
| `mw_http_requests_in_flight` | Gauge | Requests activos en tiempo real |
| `mw_nodejs_*` | built-in | Heap, CPU, event loop de Node.js |
