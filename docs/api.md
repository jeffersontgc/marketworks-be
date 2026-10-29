# Referencia de API

El backend expone **dos APIs paralelas**:
- **REST** → documentada en Swagger (`/api/docs` en desarrollo)
- **GraphQL** → accesible en `/graphql` (Playground con `GRAPHQL_PLAYGROUND=1`)

---

## API REST

### Autenticación

| Método | Ruta | Auth | Rate Limit | Descripción |
|---|---|---|---|---|
| `POST` | `/auth/register` | No | 10/15min | Registro con email y contraseña |
| `POST` | `/auth/login` | No | 10/15min | Login con email y contraseña |
| `POST` | `/auth/refresh-token` | Cookie | 5/15min | Renueva el access token |
| `POST` | `/auth/logout` | No | Global | Limpia la cookie de sesión |
| `GET` | `/auth/me` | JWT | Global | Perfil del usuario autenticado |
| `GET` | `/auth/google` | No | Omitido | Inicia OAuth con Google |
| `GET` | `/auth/google/callback` | No | Omitido | Callback de Google OAuth |

### Archivos

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `POST` | `/files/upload` | JWT | Sube un archivo a AWS S3 |

### Monitoreo

| Método | Ruta | Auth | Descripción |
|---|---|---|---|
| `GET` | `/metrics` | No | Métricas en formato Prometheus |

---

## API GraphQL

### Endpoint

```
POST http://localhost:3000/graphql
Content-Type: application/json
Authorization: Bearer <access_token>   (solo en operaciones protegidas)
```

> El esquema completo es autogenerado (code-first) en `src/schema.graphql`. Las operaciones y campos listados abajo reflejan ese SDL.

### Autenticación

Existen **dos mutaciones de registro** (no una `register` genérica): una asigna el rol `CLIENT` y otra el rol `PROFESSIONAL`. Ambas reciben el mismo `RegisterInput`.

```graphql
# Registro de cliente (rol CLIENT)
mutation RegisterClient($input: RegisterInput!) {
  registerClient(input: $input) {
    accessToken
    user { uuid firstname lastname email role { value } }
  }
}

# Registro de profesional (rol PROFESSIONAL)
mutation RegisterProfessional($input: RegisterInput!) {
  registerProfessional(input: $input) {
    accessToken
    user { uuid firstname lastname email role { value } }
  }
}

# Login
mutation Login($input: LoginInput!) {
  login(input: $input) {
    accessToken
    user { uuid firstname lastname email }
  }
}

# Renovar token (lee la cookie mw_refresh_token)
mutation { refreshToken { accessToken user { uuid } } }

# Cerrar sesión
mutation { logout { status message } }

# Perfil propio (protegido)
query { me { uuid firstname lastname email role { value } banType verificationStatus } }

# Login con Google (móvil): idToken de expo-auth-session
mutation LoginWithGoogle($idToken: String!) {
  loginWithGoogle(idToken: $idToken) {
    accessToken
    user { uuid firstname lastname email role { value } }
  }
}

# Solicitar código de restablecimiento de contraseña (se envía por email)
mutation { requestPasswordReset(email: "juan@example.com") { status message } }

# Restablecer contraseña con el código recibido
mutation {
  resetPassword(email: "juan@example.com", code: "123456", newPassword: "nuevaPass123") {
    status message
  }
}
```

> `loginWithGoogle`, `requestPasswordReset` y `resetPassword` están protegidas con `GqlThrottlerGuard` + `@Throttle({ auth: {} })` (mismo límite que `login`/`register`). `requestPasswordReset` siempre responde `ok` aunque el correo no exista (no revela cuentas) y solo actúa sobre cuentas locales con contraseña.

**`RegisterInput`** (los campos obligatorios llevan `!`):

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `firstname` | `String!` | Sí | Nombre |
| `lastname` | `String!` | Sí | Apellido |
| `email` | `String!` | Sí | Correo electrónico |
| `password` | `String!` | Sí | Contraseña |
| `location` | `LocationInput!` | Sí | `{ latitude, longitude }` (ambos `Float!`) |
| `phone` | `String` | No | Teléfono |
| `workTypeUuid` | `String` | No | Oficio del profesional |
| `languages` | `[String!]` | No | Idiomas |
| `isBilingual` | `Boolean` | No | Profesional bilingüe |
| `handlesEmergencies` | `Boolean` | No | Atiende emergencias |

### Usuarios

```graphql
# Listar usuarios (paginado + filtros)
query Users($page: Int!, $take: Int!, $search: String, $workTypeUuid: String) {
  users(page: $page, take: $take, search: $search, workTypeUuid: $workTypeUuid) {
    data { uuid firstname lastname email role { value } rating reviewsCount }
    total currentPage lastPage
  }
}

# Obtener un usuario por UUID
query { user(uuid: "...") { uuid firstname lastname email rating reviewsCount } }

# Datos propios (auto-servicio, protegidos)
query { myAddresses { uuid label latitude longitude isDefault } }
query { myDocuments { uuid documentType fileUrl } }
query { myCoverages { uuid allCoverage label latitude longitude radiusKm } }

# Actualizar el propio perfil
mutation UpdateMyProfile($input: UpdateMyProfileInput!) {
  updateMyProfile(input: $input) { status }
}

# Direcciones propias
mutation CreateAddress($input: CreateUserAddressInput!) { createAddress(input: $input) { status uuid } }
mutation UpdateAddress($input: UpdateUserAddressInput!) { updateAddress(input: $input) { status } }
mutation { removeAddress(uuid: "...") { status } }

# Coberturas propias (profesional)
mutation CreateCoverage($input: CreateCoverageInput!) { createCoverage(input: $input) { status uuid } }
mutation UpdateCoverage($input: UpdateCoverageInput!) { updateCoverage(input: $input) { status } }
mutation { removeCoverage(uuid: "...") { status } }

# Documentos propios y verificación
mutation CreateUserDoc($input: CreateUserDocInput!) { createUserDoc(input: $input) { status uuid } }
mutation { removeUserDoc(uuid: "...") { status } }
mutation { requestVerification { status } }   # pasa verificationStatus a PENDING

# Administración (rol ADMIN): crear/actualizar/eliminar cualquier usuario
mutation CreateUser($input: CreateUserInput!) { createUser(input: $input) { status uuid } }
mutation UpdateUser($input: UpdateUserInput!) { updateUser(input: $input) { status uuid } }
mutation { removeUser(uuid: "...") { status } }   # soft delete
```

**Campos calculados del tipo `User`** (resueltos por field resolvers, no son columnas directas):

| Campo | Tipo | Descripción |
|---|---|---|
| `rating` | `Float!` | Promedio de calificaciones recibidas |
| `reviewsCount` | `Int!` | Cantidad de reseñas recibidas |
| `unreadNotifications` | `Int!` | Notificaciones sin leer |
| `unreadMessages` | `Int!` | Mensajes sin leer |
| `verificationStatus` | `VerificationStatus!` | `UNVERIFIED` \| `PENDING` \| `VERIFIED` \| `REJECTED` |

### Servicios

El tipo `Service` no tiene un campo `price`: expone `priceType` (`String!`), `basePrice` (`Float`) y `currency` (`String!`, `NIO` por defecto). Además incluye `schedules`, `attributeValues` y `coverages`.

```graphql
# Listar servicios (búsqueda + filtros facetados)
query Services(
  $page: Int!, $take: Int!, $search: String
  $workUuid: String, $professionalUuid: String, $onlyActive: Boolean
  $attributeFilters: [ServiceAttributeFilterInput!]
  $numericFilters: [ServiceAttributeNumericFilterInput!]
  $booleanFilters: [ServiceAttributeBooleanFilterInput!]
  $verifiedOnly: Boolean, $bilingual: Boolean, $handlesEmergencies: Boolean
  $languages: [String!], $cityUuid: String, $municipalityUuid: String
  $minRating: Float, $priceTypes: [String!], $minPrice: Float, $maxPrice: Float
) {
  services(
    page: $page, take: $take, search: $search
    workUuid: $workUuid, professionalUuid: $professionalUuid, onlyActive: $onlyActive
    attributeFilters: $attributeFilters, numericFilters: $numericFilters, booleanFilters: $booleanFilters
    verifiedOnly: $verifiedOnly, bilingual: $bilingual, handlesEmergencies: $handlesEmergencies
    languages: $languages, cityUuid: $cityUuid, municipalityUuid: $municipalityUuid
    minRating: $minRating, priceTypes: $priceTypes, minPrice: $minPrice, maxPrice: $maxPrice
  ) {
    data {
      uuid title description priceType basePrice currency isActive
      professional { uuid firstname rating }
      work { uuid name }
      attributeValues { attributeKey optionValues valueText valueNumber valueBool }
      schedules { dayOfWeek enabled startTime endTime }
      coverages { uuid label }
    }
    total currentPage lastPage
  }
}

# Detalle de un servicio
query { service(uuid: "...") { uuid title priceType basePrice currency } }

# Crear servicio (profesional) — con atributos, horarios y coberturas en el input
mutation CreateService($input: CreateServiceInput!) {
  createService(input: $input) { status uuid }
}
# CreateServiceInput: title, description, priceType, professionalUuid (obligatorios),
#   iconUrl?, basePrice?, currency?, workUuid?, attributes?, schedules?, coverageUuids?

# Actualizar / eliminar servicio
mutation UpdateService($input: UpdateServiceInput!) { updateService(input: $input) { status } }
mutation { removeService(uuid: "...") { status } }
```

**Orden y conteo de `services`**: los servicios de profesionales con suscripción activa (`active`/`trialing`) van primero sobre **todo** el resultado (no por página); dentro de cada grupo, más recientes primero. `total` cuenta servicios; `professionalsTotal` cuenta profesionales distintos entre todos los resultados (la app muestra una card por profesional). `professionalsTotal` es nulo en `promoServices` y `myFavoriteServices`.

`contactProfessional` devuelve `ContactProfessionalResponse` (`status`, `uuid` de la conversación y `isExistingConversation`: `true` si se reutilizó una conversación abierta en vez de crear una solicitud nueva).

**Inputs de filtro facetado**:
- `ServiceAttributeFilterInput`: `{ key: String!, values: [String!]! }`
- `ServiceAttributeNumericFilterInput`: `{ key: String!, min: Float, max: Float }`
- `ServiceAttributeBooleanFilterInput`: `{ key: String!, value: Boolean! }`

### Explorar: cerca de usted y tendencias

Ambas requieren sesión (`GqlAuthGuard`).

```graphql
# Profesionales dentro del radio, ordenados por distancia (más cercano primero).
query {
  nearbyProfessionals(
    latitude: 12.1149, longitude: -86.2362, radiusKm: 10   # radio 1–50 km (por defecto 5)
    availableToday: true      # algún servicio con horario habilitado hoy (hora de Nicaragua)
    verifiedOnly: true
    handlesEmergencies: true
    minRating: 4.5
    workUuid: "..."           # solo quienes ofrecen ese oficio
    take: 30                  # máx. 50
  ) {
    distanceKm approxLatitude approxLongitude fromPrice isAvailableToday
    professional { uuid firstname lastname pictureProfile isVerified rating reviewsCount workType { name } }
  }
}

# Oficios que más crecen esta semana frente a la anterior (en la ciudad indicada o en el país).
query { trendingWorks(cityUuid: "...", limit: 5) { growthPercent work { uuid name } } }
```

- **Quién aparece**: profesionales activos (sin ban) con al menos un servicio activo y cuya cobertura incluye el punto del cliente (`allCoverage` o dentro del radio de alguna zona).
- **Privacidad**: el pin usa `approxLatitude`/`approxLongitude`, redondeadas a ~550 m. La ubicación exacta del profesional nunca sale (`professional.latitude` sigue siendo privada).
- **Distancia**: haversine desde el punto del cliente, con un prefiltro por rectángulo que usa el índice `idx_users_geo`.
- **Tendencias**: reservas (peso 3) + nuevas visitas a servicios (peso 1), últimos 7 días contra los 7 anteriores. Solo cuentan los oficios con volumen mínimo en ambas semanas y un crecimiento ≥ 15 %, así nunca se muestra "+600 %" por una visita aislada. Si no hay tendencia real, devuelve `[]`.

### Promociones (pestaña del cliente)

Ambas requieren sesión. Devuelven `[Promotion]`: `{ service { …basePrice effectivePrice promoEndAt professional }, discountPercent, distanceKm }`.

- `favoritePromotions(latitude?, longitude?, take = 30)`: promos vigentes de los profesionales favoritos del usuario de la sesión y de sus servicios guardados, mayor descuento primero. Con el punto, también calcula `distanceKm`.
- `nearbyPromotions(latitude, longitude, radiusKm = 5, take = 30)`: promos vigentes de profesionales dentro del radio que cubren el punto, más cercanas primero (misma búsqueda geográfica que `nearbyProfessionals`).

"Vigente" es la misma condición en todo el backend (`services/services/active-promo.sql.ts`): servicio activo, promo habilitada, con precio y `now()` entre `promo_start_at` y `promo_end_at`.

### Reservas y reseñas

> **Todas las operaciones de reservas exigen `Authorization: Bearer`** (salvo `reviews`, pública). El actor sale del token: un no-admin solo ve/modifica reservas donde es cliente o profesional (las ajenas responden `404`), y `clientUuid`/`professionalUuid` deben ser el propio usuario. Los campos `actorUuid`, `clientUuid`/`professionalUuid` de `CreateReviewInput` y `reporterUuid` están **deprecados y se ignoran**.
>
> - `updateBooking`: un no-admin solo cambia `status` (fecha, dirección y precio → `403`). Transiciones por rol: el **cliente** solo cancela (desde `PENDING`/`ACCEPTED`/`ON_THE_WAY`); el **profesional** acepta, sale "en camino", cancela y completa un trabajo `IN_PROGRESS`. `IN_PROGRESS` solo se alcanza con `startBookingWithPin` (solo el profesional; con rate limit `auth`). Aceptar genera el PIN si falta. Al cancelar acepta `cancellationReason` + `cancellationNote`.
> - `startPin` solo se devuelve al **cliente** de la reserva (o admin); a cualquier otro llega `null`.
> - `createReview`: solo el cliente, reserva `COMPLETED`, una por reserva (`409`). `createUserReport`: el reportado debe ser la contraparte de la reserva; no se duplican reportes abiertos (`409`).
> - `removeBooking`: solo admin.

```graphql
# Listar reservas (paginado en el servidor; take máx. 100)
query Bookings($page: Int!, $take: Int!, $statuses: [BookingStatus!], $clientUuid: String) {
  bookings(page: $page, take: $take, statuses: $statuses, clientUuid: $clientUuid, sort: ACTIVE_FIRST) {
    data { uuid title status scheduledAt service { title } professional { firstname } }
    total currentPage nextPage lastPage
  }
}
# sort: CREATED_DESC (default) | ACTIVE_FIRST | SCHEDULED_ASC | SCHEDULED_DESC

# Conteos por filtro de "Mis reservas" (todo el historial del usuario del token)
query { myBookingCounts(asProfessional: false) { all active completed cancelled } }

# Cancelar con motivo (lo ve la contraparte; se guardan cancelledBy + cancelledAt)
mutation {
  updateBooking(input: {
    uuid: "...", status: CANCELLED,
    cancellationReason: SCHEDULE_CONFLICT, cancellationNote: "Me surgió un viaje"
  }) { status }
}

# Detalle de una reserva
query { booking(uuid: "...") { uuid status startPin startedAt totalPrice } }

# Reseñas de un profesional
query { reviews(professionalUuid: "...", take: 20) { uuid rating comment replyText } }

# Crear / actualizar / eliminar reserva
mutation CreateBooking($input: CreateBookingInput!) { createBooking(input: $input) { status uuid } }
mutation UpdateBooking($input: UpdateBookingInput!) { updateBooking(input: $input) { status } }
mutation { removeBooking(uuid: "...") { status } }

# Iniciar la reserva validando el PIN de 6 dígitos (pasa a IN_PROGRESS)
mutation { startBookingWithPin(uuid: "...", pin: "123456") { status } }

# Crear reseña y reportar a un usuario
mutation CreateReview($input: CreateReviewInput!) { createReview(input: $input) { status uuid } }
mutation CreateUserReport($input: CreateUserReportInput!) { createUserReport(input: $input) { status } }
```

### Conversaciones y mensajería

La mensajería en tiempo real también viaja por **socket.io** en el namespace `/conversations`. Un mensaje se puede enviar por socket o por la mutación `sendMessage`: en ambos casos se publica `new_message` en tiempo real. El campo de texto del mensaje es `messageText` (no `content`).

**Socket (`/conversations`)** — handshake con el JWT (`auth.token` o `Authorization: Bearer`). Al conectar, el socket entra a su sala personal `user:<uuid>`. Cuando el JWT vence, el servidor emite `session_expired` y corta el socket; el cliente debe reconectar con un token vigente (la app lo lee en cada reconexión). Con varias instancias, los eventos cruzan entre ellas por Redis (`@socket.io/redis-adapter`).

| Cliente → servidor | Respuesta (ack) / efecto | Cupo por socket |
|---|---|---|
| `join_conversation { conversationUuid }` | `{ status }`; valida que participe (sin cargar mensajes) | 30 / 10 s |
| `send_message { conversationUuid, messageType, content?, offerAmount?, files? }` | `{ status: "ok", uuid }` o `{ status: "error", message }`; publica `new_message` | 20 / 10 s |
| `typing { conversationUuid, isTyping }` | reenvía `typing { userUuid, isTyping }` a la otra parte | 30 / 10 s |
| `read_conversation { conversationUuid }` | emite `messages_read { readerUuid, readAt }` | 30 / 10 s |

Si un socket supera el cupo, `send_message` y `join_conversation` responden `{ status: "error" }` y `typing` y `read_conversation` se descartan sin aviso.

Servidor → sala del hilo: `new_message`, `messages_read`, `typing`, `offers_updated { offers: [{ uuid, offerStatus }] }` (aceptada/rechazada/contraofertada) y `conversation_updated { isClosed }` (al completar/cancelar la reserva).

Servidor → sala personal: `conversation_activity { conversationUuid, message }` por cada mensaje nuevo de cualquiera de sus chats (la lista de conversaciones se actualiza con esto, sin polling).

El `message` de los eventos solo incluye del remitente `uuid`, `firstname`, `lastname` y `pictureProfile`.

**Ofertas**: `respondToOffer` solo responde una oferta `PENDING` (actualización atómica: dos respuestas simultáneas no pueden aceptar dos veces → `409`), en un chat abierto y con la reserva en `PENDING`/`ACCEPTED`/`ON_THE_WAY`. Aceptar fija `totalPrice`, genera el PIN y pasa la reserva a `ACCEPTED` solo si estaba `PENDING` (no hace retroceder un trabajo en camino). Enviar una oferta nueva marca las pendientes como `COUNTERED`. El monto debe ser > 0.

```graphql
# Listar conversaciones (paginado)
query Conversations($page: Int!, $take: Int!, $userUuid: String) {
  conversations(page: $page, take: $take, userUuid: $userUuid) {
    data {
      uuid isClosed unreadCount lastMessagePreview lastMessageAt
      client { uuid firstname }
      professional { uuid firstname }
    }
    total currentPage lastPage
  }
}

# Detalle de conversación con la página de mensajes más reciente (orden cronológico).
# `messagePage(take = 30, máx. 100, beforeUuid?)`: con `beforeUuid` trae los
# anteriores a ese mensaje (cursor por fecha + id). `hasMore` = quedan más antiguos.
query {
  conversation(uuid: "...") {
    uuid
    messagePage(take: 30) {
      hasMore
      data { uuid type messageText offerAmount offerStatus isRead createdAt }
    }
  }
}

# Contactar a un profesional (crea la reserva + conversación iniciales)
mutation {
  contactProfessional(
    clientUuid: "...", serviceUuid: "...",
    scheduledDate: "2026-07-10T15:00:00Z", addressUuid: "..."
  ) { status uuid }
}

# Enviar mensaje (texto u oferta)
mutation CreateMessage($input: CreateMessageInput!) {
  createMessage(input: $input) { status uuid }
}
# CreateMessageInput: conversationUuid, senderUuid, messageType (obligatorios),
#   content?, offerAmount?, files?

# Marcar conversación como leída
mutation { markConversationAsRead(conversationUuid: "...", userUuid: "...") { status } }

# Responder a una oferta (aceptar / rechazar)
mutation { respondToOffer(messageUuid: "...", userUuid: "...", accept: true) { status } }
```

### Notificaciones

```graphql
# Listar notificaciones de un usuario (paginado)
query Notifications($page: Int!, $take: Int!, $userUuid: String!, $isRead: Boolean) {
  notifications(page: $page, take: $take, userUuid: $userUuid, isRead: $isRead) {
    data { uuid type title description redirectUuid isRead createdAt }
    total currentPage lastPage
  }
}

# Marcar una / todas como leídas
mutation { markNotificationAsRead(uuid: "...") { status } }
mutation { markAllNotificationsAsRead(userUuid: "...") { status } }
```

### Suscripciones

```graphql
# Mi suscripción activa (el tipo Subscription NO tiene campo `plan`)
query {
  mySubscription {
    uuid status stripePriceId
    currentPeriodStart currentPeriodEnd cancelAtPeriodEnd
    invoices { uuid amount currency invoicePdf paidAt }
  }
}

# Crear sesión de pago (Stripe Checkout)
mutation CreateCheckoutSession($input: CheckoutSessionInput!) {
  createCheckoutSession(input: $input) { url }   # CheckoutSessionInput: { priceId }
}

# Portal de cliente de Stripe (gestionar/cancelar suscripción)
mutation { createCustomerPortal { url } }
```

### Analíticas

Queries de solo lectura sobre tablas de KPI desnormalizadas. Las de administrador aceptan rango opcional `startDate` / `endDate` (String); las del profesional reciben `professionalUuid`.

```graphql
# KPIs de administrador
query { adminFinancialsKpis(startDate: "2026-01-01", endDate: "2026-07-01") {
  workName totalRevenueNio totalRevenueUsd averageBookingPrice totalCompletedJobs } }
query { adminSecurityAudits { userFullName accumulatedReports currentBanStatus } }
query { adminMarketplaceHealth {
  totalRegisteredUsers totalActiveServices totalBookingsCompleted conversionRate } }
query { adminSubscriptionsKpis {
  totalActiveSubscribers monthlyRecurringRevenue totalCollectedUsd } }

# KPIs del profesional
query { professionalFinancials(professionalUuid: "...") {
  totalEarnedNio jobsCompletedCount jobsCancelledCount } }
query { professionalConversions(professionalUuid: "...") {
  chatsOpenedCount offersSentCount offersAcceptedCount chatToBookingRate } }
query { professionalReputation(professionalUuid: "...") {
  avgRating totalReviewsCount fiveStarCount mostProfitableServiceName } }
query { professionalMonthlyTrend(professionalUuid: "...") {
  year month earnedNio jobsCompletedCount } }
```

---

## Convenciones de la API

### Respuesta de éxito (mutaciones)

```json
{
  "status": "ok",
  "uuid": "d3b07384-d113-49c3-a5f1-831818274771"
}
```

### Respuesta de error estándar

```json
{
  "statusCode": 400,
  "message": ["email must be an email"],
  "error": "Bad Request"
}
```

### Errores comunes

| Código | Descripción |
|---|---|
| `400` | Datos inválidos (validación de DTO) |
| `401` | No autenticado / token expirado |
| `403` | Autenticado pero sin permisos (rol incorrecto) |
| `404` | Recurso no encontrado |
| `409` | Conflicto (ej: email ya registrado) |
| `429` | Rate limit superado |
| `500` | Error interno del servidor |

---

## Swagger (desarrollo)

Disponible en: **`http://localhost:3000/api/docs`**

Autenticación en Swagger:
1. Clic en **Authorize** (candado)
2. Pegar el `accessToken` obtenido del login
3. Clic en **Authorize**
4. Todos los endpoints con `🔒` ya tienen el token

> El endpoint `/api/docs` no existe en producción (`NODE_ENV=production`).
