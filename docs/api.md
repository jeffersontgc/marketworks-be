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

### Autenticación

```graphql
# Registro
mutation Register($input: RegisterInput!) {
  register(input: $input) {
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

# Renovar token
mutation { refreshToken { accessToken user { uuid } } }

# Cerrar sesión
mutation { logout { status message } }

# Perfil propio (protegido)
query { me { uuid firstname lastname email role { value } banType } }
```

### Usuarios

```graphql
# Listar usuarios (paginado)
query FetchUsers($args: FetchUsersArgs!) {
  users(args: $args) {
    data { uuid firstname lastname email role { value } }
    total currentPage lastPage
  }
}

# Obtener un usuario por UUID
query { user(uuid: "...") { uuid firstname lastname email } }

# Crear usuario (con rol)
mutation CreateUser($input: CreateUserInput!) {
  createUser(input: $input) { status uuid }
}

# Actualizar usuario
mutation UpdateUser($input: UpdateUserInput!) {
  updateUser(input: $input) { status uuid }
}

# Eliminar usuario (soft delete)
mutation { removeUser(uuid: "...") { status } }
```

### Servicios

```graphql
# Listar servicios
query { services { uuid title description price professional { uuid firstname } } }

# Crear servicio (profesional)
mutation CreateService($input: CreateServiceInput!) {
  createService(input: $input) { status uuid }
}
```

### Reservas

```graphql
# Mis reservas
query { myBookings { uuid status scheduledAt service { title } professional { firstname } } }

# Crear reserva
mutation CreateBooking($input: CreateBookingInput!) {
  createBooking(input: $input) { status uuid }
}

# Actualizar estado
mutation UpdateBookingStatus($uuid: String!, $status: BookingStatus!) {
  updateBookingStatus(uuid: $uuid, status: $status) { status }
}
```

### Conversaciones

```graphql
# Mis conversaciones
query {
  myConversations {
    uuid
    client { uuid firstname }
    professional { uuid firstname }
    messages { content type createdAt }
  }
}

# Enviar mensaje
mutation SendMessage($input: SendMessageInput!) {
  sendMessage(input: $input) { status }
}
```

### Suscripciones

```graphql
# Mi suscripción activa
query { mySubscription { status currentPeriodEnd plan } }

# Crear sesión de pago (Stripe Checkout)
mutation { createCheckoutSession(priceId: "price_xxx") { url } }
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
