# Módulos del Proyecto

Descripción detallada de cada módulo NestJS, su responsabilidad y sus dependencias.

---

## AuthModule `src/auth/`

**Responsabilidad**: Todo el ciclo de autenticación y autorización.

### Componentes

| Archivo | Tipo | Descripción |
|---|---|---|
| `auth.service.ts` | Service | Lógica de registro, login, refresh, OAuth, login con idToken de Google y restablecimiento de contraseña por código (email vía Resend) |
| `auth.controller.ts` | Controller (REST) | Endpoints REST documentados en Swagger |
| `auth.resolver.ts` | Resolver (GraphQL) | Mutations: `registerClient`, `registerProfessional`, `login`, `loginWithGoogle`, `requestPasswordReset`, `resetPassword`, `logout`, `refreshToken`. Query: `me` |
| `guards/gql-throttler.guard.ts` | Guard | Rate limiting de mutations de auth (`@Throttle({ auth: {} })`) |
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
| `dto/register.input.ts` | DTO | Input de registro (`RegisterInput`): `firstname`, `lastname`, `email`, `password`, `location` (obligatorios); `phone?`, `workTypeUuid?`, `languages?`, `isBilingual?`, `handlesEmergencies?` |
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
| `UserAddress` | `user_addresses` | Direcciones guardadas del cliente (coordenadas + predeterminada) |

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
| `verificationStatus` | enum | `UNVERIFIED` \| `PENDING` \| `VERIFIED` \| `REJECTED` |
| `pictureProfile` | varchar | URL de foto de perfil |
| `passwordResetCode` | varchar nullable | Hash bcrypt del código de restablecimiento (`@HideField`, oculto en GraphQL) |
| `passwordResetExpires` | timestamp nullable | Expiración del código de restablecimiento — 15 min (`@HideField`, oculto en GraphQL) |

### Campos calculados de `User` (field resolvers)

Resueltos en tiempo de consulta, no son columnas de la tabla:

| Campo | Tipo | Descripción |
|---|---|---|
| `rating` | Float | Promedio de calificaciones recibidas |
| `reviewsCount` | Int | Cantidad de reseñas recibidas |
| `unreadNotifications` | Int | Notificaciones sin leer |
| `unreadMessages` | Int | Mensajes sin leer |

---

## WorksModule `src/works/`

**Responsabilidad**: Tipos de trabajo que los profesionales pueden ofrecer (plomería, electricidad, etc.), incluyendo el registro de atributos especializados por oficio.

### Entidades

| Entidad | Tabla | Descripción |
|---|---|---|
| `Work` | `works` | Oficio/categoría de trabajo |
| `WorkAttribute` | `work_attributes` | Definición de un atributo configurable por oficio |
| `WorkAttributeOption` | `work_attribute_options` | Opciones de atributos de tipo select |

---

## ServicesModule `src/services/`

**Responsabilidad**: Servicios publicados por profesionales. Un servicio es una oferta concreta de trabajo con tipo de precio (`priceType`), precio base (`basePrice`), moneda (`currency`), horario, coberturas y valores de atributos especializados.

### Entidades

| Entidad | Tabla | Descripción |
|---|---|---|
| `Service` | `services` | Oferta de servicio del profesional |
| `ServiceSchedule` | `service_schedules` | Horario semanal de disponibilidad |
| `ServiceCoverage` | `service_coverages` | Puente N:M servicio ↔ cobertura |
| `ServiceAttributeValue` | `service_attribute_values` | Valores de atributos especializados asignados al servicio |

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
PENDING → ACCEPTED → ON_THE_WAY → IN_PROGRESS → COMPLETED
                ↓
           CANCELLED
```

> `ON_THE_WAY` indica que el profesional va en camino; el paso a `IN_PROGRESS` se dispara al validar el PIN de inicio (`startBookingWithPin`).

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
- `BOOKING` — Evento de reserva (creación / cambio de estado)
- `PROMO` — Promoción de un servicio guardado en favoritos
- `SYSTEM` — Avisos del sistema (suscripción, hitos, verificación, soporte)

Los fan-outs masivos y recordatorios diferidos corren en BullMQ (`processors/notifications-fanout.processor.ts`, cola `notifications`, lotes de 500/BD y 100/push).

---

## SupportModule `src/support/`

**Responsabilidad**: Soporte al cliente — tickets con prioridad Pro, FAQs editables y chat de soporte (conversación sin reserva).

### Componentes

| Archivo | Tipo | Descripción |
|---|---|---|
| `services/support.service.ts` | Service | createTicket (congela `isPro` vía SQL a suscripciones y notifica a los agentes), myTickets, rateTicket (1–5, cierra), listTickets (**Pro primero, luego el más antiguo**), assignTicket, replyTicket (crea/reusa la conversación SUPPORT y marca `firstResponseAt` con `NOW()` de la BD), resolveTicket (notifica y pide calificar), updateStatus (timeline), listAgents/createAgent/setAgentStatus (suspensión = `banType PERMANENT`), metrics, CRUD de FAQs |
| `resolvers/support.resolver.ts` | Resolver | Usuario: `createSupportTicket`, `mySupportTickets`, `rateSupportTicket`, `supportFaqs` (pública). Agente (`SupportRoleGuard`): `supportTickets`, `supportTicket`, `assignSupportTicket`, `replySupportTicket`, `resolveSupportTicket`, `updateSupportTicketStatus`, `supportMetrics`, `allSupportFaqs` + CRUD FAQs. Admin (`AdminRoleGuard`): `supportAgents`, `createSupportAgent`, `setSupportAgentStatus` |
| `entities/support-ticket.entity.ts` | Entity | Ticket: título, motivo, categoría, estado, `is_pro` congelado, agente asignado, conversación, `first_response_at`, `resolved_at`, rating |
| `entities/support-faq.entity.ts` | Entity | FAQ: pregunta, respuesta, audiencia (ALL/CLIENT/PROFESSIONAL), orden, activa |

### Guards relacionados (en `src/auth/guards/`)
- `support-role.guard.ts` — rol SUPPORT o ADMIN.
- `admin-role.guard.ts` — solo ADMIN (CRUD de agentes).

### Dependencias externas
- `ConversationsModule` (chat de soporte reusa `sendMessage`; `conversations.booking_id` es nullable y `type` distingue SERVICE/SUPPORT)
- `NotificationsModule` (avisos al usuario y a los agentes)
- `TypeOrmModule` → `SupportTicket`, `SupportFaq`, `User`, `Role`, `Conversation`

### Frontends que lo consumen
- App móvil: pantalla "Soporte" del perfil (ambos roles).
- `marketworks-fe/apps/support` (puerto 3003): panel de agentes (rol SUPPORT).
- `marketworks-fe/apps/console` (puerto 3002): tickets globales + métricas, CRUD de agentes y FAQs (rol ADMIN).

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
