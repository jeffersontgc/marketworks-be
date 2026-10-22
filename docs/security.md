# Seguridad

Documentación de todas las medidas de seguridad implementadas en el backend.

---

## Resumen de Capas de Protección

```
Internet
    │
    ▼
┌─────────────────────────────────────────────────────┐
│  1. Body Size Limit (1MB) — Anti-DoS               │
│  2. Helmet Headers HTTP — Anti-Phishing/XSS        │
│  3. CORS Estricto — Anti-Phishing/CSRF             │
│  4. Rate Limiting selectivo (solo endpoints auth)  │
│  5. Rate Limiting Auth (10 req/15min)              │
│  6. Rate Limiting Strict (5 req/15min)             │
│  7. ValidationPipe — Anti-injection/property       │
│  8. JWT Auth Guard — Endpoints protegidos          │
│  9. GraphQL Depth Limit (7 niveles) — Anti-DoS     │
│ 10. JWT Secrets fuertes (≥32 chars)                │
└─────────────────────────────────────────────────────┘
    │
    ▼
  Lógica de negocio
```

---

## 1. Helmet — Headers HTTP de Seguridad

**Archivo**: [main.ts](../src/main.ts)
**Protege contra**: Phishing por iframes, XSS, MIME sniffing, exposición del stack

| Header activado | Valor | Protección |
|---|---|---|
| `X-Frame-Options` | `DENY` | Bloquea tu app en iframes de otros dominios (anti-clickjacking) |
| `X-Content-Type-Options` | `nosniff` | Previene MIME type sniffing |
| `X-Powered-By` | Eliminado | Oculta que usas Express/NestJS |
| `Strict-Transport-Security` | `max-age=31536000` | Fuerza HTTPS (solo en producción) |
| `Content-Security-Policy` | `default-src 'self'` | Restringe carga de recursos externos (solo en producción) |

---

## 2. CORS — Cross-Origin Resource Sharing

**Archivo**: [main.ts](../src/main.ts)
**Protege contra**: Peticiones maliciosas desde sitios de phishing

### Comportamiento

| Entorno | Orígenes permitidos |
|---|---|
| `development` | Todos (para facilitar el desarrollo con Postman/curl) |
| `production` | Solo los listados en `FRONTEND_URL` |

```typescript
// Soporta múltiples orígenes en producción:
FRONTEND_URL=https://app.marketworks.cl,https://admin.marketworks.cl
```

### Headers de CORS configurados
- `Access-Control-Allow-Credentials: true` — Permite el envío de cookies (refresh token)
- `Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`
- `Access-Control-Allow-Headers: Content-Type, Authorization`
- Pre-flight cacheado por `maxAge: 86400` (24 horas)

---

## 3. Rate Limiting — Anti-DDoS / Anti-Brute Force

**Módulo**: `@nestjs/throttler` — **Archivo**: [app.module.ts](../src/app.module.ts)

> **Importante**: **NO existe un `ThrottlerGuard` global**. El propio `app.module.ts` lo documenta: *"Sin ThrottlerGuard global: el rate limiting se aplica de forma explícita solo en los endpoints/mutations de autenticación (login y register)."* El perfil `default` (100 req/min) está **definido** en la configuración del `ThrottlerModule` pero **no se aplica** a todos los endpoints; solo los perfiles referenciados vía `@Throttle` en los endpoints de auth entran en vigor.

### Perfiles de Throttling

| Perfil | Límite | Ventana | Dónde se aplica |
|---|---|---|---|
| `default` | 100 requests | 1 minuto | Definido pero **no aplicado globalmente** |
| `auth` | 10 requests | 15 minutos | `POST /auth/login`, `POST /auth/register` (vía `@Throttle`) |
| `strict` | 5 requests | 15 minutos | `POST /auth/refresh-token` (vía `@Throttle`) |

### Respuesta al superar el límite

```json
HTTP 429 Too Many Requests
{
  "statusCode": 429,
  "message": "ThrottlerException: Too Many Requests"
}
```

### Endpoints exentos de throttling
- `GET /auth/google` — Gestionado por Google
- `GET /auth/google/callback` — Callback OAuth (uso único)

---

## 4. GraphQL Depth Limit — Anti-DoS por Query Abusiva

**Archivo**: [app.module.ts](../src/app.module.ts)
**Librería**: `graphql-depth-limit`

Limita la profundidad máxima de anidación de queries GraphQL a **7 niveles**.

```graphql
# ✅ Permitido (profundidad 3):
query {
  me {
    bookings {
      professional {
        uuid
      }
    }
  }
}

# ❌ Bloqueado (profundidad 8):
query {
  me { bookings { professional { services { bookings { client { role { uuid } } } } } } }
}
```

---

## 5. Body Size Limit — Anti-DoS por Payload Gigante

**Archivo**: [main.ts](../src/main.ts)

Todos los request bodies están limitados a **1MB** (JSON y urlencoded).

```
Solicitud > 1MB → 413 Payload Too Large
```

---

## 6. JWT — Tokens de Autenticación

### Access Token
- Duración: **15 minutos** (configurable con `JWT_ACCESS_EXPIRATION`)
- Transmisión: Header `Authorization: Bearer <token>`
- Payload: `{ sub: uuid, email, role }`

### Refresh Token
- Duración: **7 días** (configurable con `JWT_REFRESH_EXPIRATION`)
- Transmisión: Cookie `mw_refresh_token`
- Flags de cookie: `httpOnly`, `sameSite: lax`, `secure` (en producción)
- Payload: solo `{ sub: uuid }` (mínimo necesario)

### Requisitos de los secretos
- Mínimo **32 caracteres**
- Validados al arrancar por el schema de Joi en `AppModule`
- Generar con: `openssl rand -hex 32`

---

## 7. ValidationPipe — Anti-Injection

**Archivo**: [main.ts](../src/main.ts)

```typescript
new ValidationPipe({
  whitelist: true,            // Descarta cualquier campo no declarado en el DTO
  forbidNonWhitelisted: true, // Lanza error 400 si llegan campos extra
  transform: true,            // Transforma tipos automáticamente
})
```

---

## 8. Swagger — Solo en Desarrollo

La documentación de Swagger (`/api/docs`) **solo se expone** cuando `NODE_ENV !== 'production'`.

En producción, el endpoint devuelve 404, evitando que atacantes puedan descubrir la superficie de ataque de la API.

---

## 9. Autorización por recurso — Reservas

**Archivo**: [bookings.resolver.ts](../src/bookings/resolvers/bookings.resolver.ts) · política en [booking-transitions.ts](../src/bookings/policies/booking-transitions.ts)

- Todas las queries y mutations de reservas usan `GqlAuthGuard`; el actor se resuelve del JWT (nunca de un argumento).
- Un no-admin solo accede a reservas donde es cliente o profesional; las ajenas responden "no encontrado" (no se revela su existencia).
- Transiciones de estado validadas por rol; solo el profesional inicia con PIN (`startBookingWithPin`, con `@Throttle({ auth })` contra fuerza bruta del PIN de 4 dígitos).
- `startPin` se oculta a todo el que no sea el cliente de la reserva.

## 10. Autorización en el resto de la API

| Patrón | Dónde | Cómo |
|---|---|---|
| **Solo ADMIN** | `users`, `createUser` (asigna roles), `updateUser`, `removeUser`, `resolveVerification`, `createWork`/`updateWork`/`removeWork`, `subscriptions`, `subscription`, `createSubscription`/`updateSubscription`, `admin*Kpis`/`adminSecurityAudits`/`adminMarketplaceHealth`, `createNotification`, `createConversation` | `@UseGuards(GqlAuthGuard, AdminRoleGuard)` |
| **"Soy yo"** (el uuid de usuario del argumento debe ser el del token) | favoritos, `notifications`, `markAllNotificationsAsRead`, `sendTestPush`, `conversations`, `contactProfessional`, `sendMessage`, `markConversationAsRead`, `respondToOffer`, `registerView`, `professionalViewSummary`, `professionalFinancials`, `professionalReputation`, `createService` | `OwnUserArgsGuard` + `@OwnUserArgs('userUuid' \| 'input.senderUuid' …)` ([own-user-args.guard.ts](../src/auth/guards/own-user-args.guard.ts)). Se declara por operación porque el mismo nombre no siempre es "yo". El admin puede actuar por cualquiera. |
| **Dueño del recurso** | `conversation`, `sendMessage`, `markConversationAsRead`, `respondToOffer` (participantes; agentes de soporte solo en chats SUPPORT), `markNotificationAsRead`, `updateService`/`removeService` | Chequeo en el servicio (`assertCanAccess`, `assertOwnsService`…). Lo ajeno responde "no existe". |
| **Privacidad por campo** | `User.email`, `latitude`, `longitude`, `banUntil`, `banReason`, `unreadMessages`, `unreadNotifications`, `subscription` → solo el propio usuario o admin. `User.phone` → además, quien comparte una reserva con él | `@ResolveField` en `UsersResolver` con [user-privacy.ts](../src/users/privacy/user-privacy.ts). Necesario porque `User` aparece anidado en queries públicas (`reviews.client`, `services.professional`). Login/registro marcan al usuario devuelto como "vista propia". |

Públicas a propósito: catálogos (`cities`, `municipalities`, `works`, `roles`), búsqueda/descubrimiento (`services`, `service`, `popularServices`, `promoServices`, `topRatedProfessionals`, `popularWorks`), `user` (perfil público, sin campos privados), `reviews` y `supportFaqs`.

> `login` vuelve a tener `@Throttle({ auth: {} })` (estaba comentado: el login quedaba con el límite por defecto de 100/min).

## Checklist de Seguridad para Producción

- [ ] `NODE_ENV=production` activado
- [ ] `JWT_SECRET` y `JWT_REFRESH_SECRET` con ≥ 32 chars únicos
- [ ] `FRONTEND_URL` apunta al dominio real del frontend (sin comodines)
- [ ] `GRAPHQL_PLAYGROUND` vacío o `0`
- [ ] `POSTGRES_SSL=true`
- [ ] Servidor detrás de un reverse proxy (nginx/Cloudflare) que maneje TLS
- [ ] Cloudflare o WAF externo para bloquear DDoS volumétrico a nivel de red
- [ ] Logs de acceso monitoreados (Sentry configurado con `SENTRY_DSN`)
- [ ] Métricas activas y alertas configuradas en Grafana (tasa de errores 5xx > umbral)
