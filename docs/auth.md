# Autenticación y Autorización

## Estrategia General

El sistema usa **dos tokens**:

| Token | Duración | Almacenamiento | Uso |
|---|---|---|---|
| **Access Token** (JWT) | 15 minutos | `Authorization: Bearer <token>` en header | Autenticar cada request |
| **Refresh Token** (JWT) | 7 días | Cookie `mw_refresh_token` (httpOnly, secure) | Renovar el access token |

---

## Flujo de Login Local

```
Cliente                    Backend
  │                           │
  ├─── POST /auth/login ──────►│
  │    { email, password }     │
  │                           ├── Busca usuario por email
  │                           ├── Compara hash bcrypt
  │                           ├── Genera accessToken (15m)
  │                           ├── Genera refreshToken (7d)
  │                           ├── Setea cookie mw_refresh_token
  │◄── { accessToken, user } ─┤
  │                           │
```

## Flujo de Google OAuth 2.0

```
Cliente                    Backend                    Google
  │                           │                          │
  ├── GET /auth/google ───────►│                          │
  │                           ├── Redirige ──────────────►│
  │                           │                          │ (usuario da permiso)
  │                           │◄── callback + código ────┤
  │                           ├── Intercambia código por perfil
  │                           ├── Crea o actualiza usuario
  │                           ├── Genera tokens
  │◄── Redirect con ?token= ──┤
  │    (frontend/auth/callback)│
```

## Flujo de Refresh Token

```
Cliente                    Backend
  │                           │
  ├─── POST /auth/refresh-token►│
  │    (cookie automática)     │
  │                           ├── Lee cookie mw_refresh_token
  │                           ├── Verifica firma JWT (refreshSecret)
  │                           ├── Busca usuario en BD
  │                           ├── Genera nuevo accessToken
  │                           ├── Rota el refreshToken (nueva cookie)
  │◄── { accessToken, user } ─┤
```

---

## Guards

| Guard | Archivo | Contexto | Descripción |
|---|---|---|---|
| `JwtAuthGuard` | `guards/jwt-auth.guard.ts` | REST | Valida Bearer Token en endpoints HTTP |
| `GqlAuthGuard` | `guards/gql-auth.guard.ts` | GraphQL | Adapta el contexto GQL para passport-jwt |
| `GoogleAuthGuard` | `guards/google-auth.guard.ts` | REST | Inicia/completa flujo OAuth Google |
| `RolesGuard` | `guards/roles.guard.ts` | REST + GQL | Verifica que el rol del usuario sea el requerido |

## Estrategias Passport

| Estrategia | Archivo | Descripción |
|---|---|---|
| `jwt` | `strategies/jwt.strategy.ts` | Extrae token del header `Authorization: Bearer`. Valida firma, expiración, usuario activo y no baneado |
| `google` | `strategies/google.strategy.ts` | Maneja el callback OAuth de Google y normaliza el perfil |

### Validaciones del JwtStrategy

La estrategia JWT rechaza la petición si:
- El token está expirado o la firma es inválida
- El usuario no existe en BD (`uuid` del sub)
- El usuario tiene `deletedAt` (soft delete)
- El usuario tiene `banType !== ACTIVE`

---

## Decoradores

| Decorador | Archivo | Uso |
|---|---|---|
| `@CurrentUser()` | `decorators/current-user.decorator.ts` | Extrae el usuario del contexto GraphQL |
| `@CurrentUserRest()` | `decorators/current-user-rest.decorator.ts` | Extrae el usuario de `req.user` en contexto HTTP |

---

## Endpoints REST de Auth

| Método | Ruta | Rate Limit | Auth | Descripción |
|---|---|---|---|---|
| `POST` | `/auth/register` | 10/15min | No | Registro local |
| `POST` | `/auth/login` | 10/15min | No | Login con email y contraseña |
| `POST` | `/auth/refresh-token` | 5/15min | Cookie | Renueva el access token |
| `POST` | `/auth/logout` | Global | No | Limpia la cookie de sesión |
| `GET` | `/auth/me` | Global | JWT | Perfil del usuario autenticado |
| `GET` | `/auth/google` | Omitido | No | Inicia OAuth con Google |
| `GET` | `/auth/google/callback` | Omitido | No | Callback de Google OAuth |

---

## Operaciones GraphQL de Auth

Existen **dos mutaciones de registro** en GraphQL, según el rol a asignar. Ambas reciben el mismo `RegisterInput`, cuyo campo `location: LocationInput!` (`{ latitude, longitude }`) es **obligatorio**.

```graphql
# Registro de cliente (asigna rol CLIENT)
mutation {
  registerClient(input: {
    firstname: "Juan"
    lastname: "Pérez"
    email: "juan@example.com"
    password: "miPassword123"
    location: { latitude: 12.135, longitude: -86.251 }   # obligatorio
    phone: "+50588888888"   # opcional
  }) {
    accessToken
    user { uuid email firstname lastname role { value } }
  }
}

# Registro de profesional (asigna rol PROFESSIONAL)
mutation {
  registerProfessional(input: {
    firstname: "Ana"
    lastname: "López"
    email: "ana@example.com"
    password: "miPassword123"
    location: { latitude: 12.135, longitude: -86.251 }
    workTypeUuid: "..."          # opcional (oficio)
    languages: ["es", "en"]       # opcional
    isBilingual: true              # opcional
    handlesEmergencies: false      # opcional
  }) {
    accessToken
    user { uuid email role { value } }
  }
}

# Login
mutation {
  login(input: { email: "juan@example.com", password: "miPassword123" }) {
    accessToken
    user { uuid email }
  }
}

# Renovar token (lee la cookie automáticamente)
mutation {
  refreshToken {
    accessToken
    user { uuid }
  }
}

# Cerrar sesión
mutation {
  logout { status message }
}

# Obtener perfil (requiere Authorization: Bearer <token>)
query {
  me { uuid firstname lastname email role { value } }
}
```

---

## Roles del Sistema

| Enum `UserRole` | Descripción |
|---|---|
| `ADMIN` | Acceso total al sistema |
| `PROFESSIONAL` | Puede publicar servicios y gestionar reservas como proveedor |
| `CLIENT` | Puede buscar servicios y realizar reservas |

> El rol se asigna al momento del registro. La mutation `registerClient` asigna el rol `CLIENT` y `registerProfessional` el rol `PROFESSIONAL` (el endpoint REST `POST /auth/register` asigna `CLIENT`). La mutation admin `createUser` permite especificar el rol con el campo `roleValue`.
