# Variables de Entorno

Todas las variables que el backend requiere, con sus valores de ejemplo para desarrollo.

---

## Archivo `.env` completo (desarrollo)

```env
# ── Entorno ──────────────────────────────────────────────────────
NODE_ENV=development
PORT=3000

# ── Base de Datos PostgreSQL ─────────────────────────────────────
POSTGRES_HOST=localhost
POSTGRES_PORT=5433
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=marketworks
POSTGRES_SSL=false

# ── JWT — Mínimo 32 caracteres en producción ─────────────────────
JWT_SECRET=super-secret-key-marketworks-2024-secure
JWT_ACCESS_EXPIRATION=15m
JWT_REFRESH_SECRET=refresh-secret-key-marketworks-2024-secure
JWT_REFRESH_EXPIRATION=7d

# ── Google OAuth 2.0 ─────────────────────────────────────────────
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_CALLBACK_URL=http://localhost:3000/auth/google/callback
# Client IDs de Google permitidos como audiencia del idToken (app móvil).
# Separar con coma (ej. el client id web + el android). Usado por loginWithGoogle.
GOOGLE_ALLOWED_AUDS=web-client-id.apps.googleusercontent.com,android-client-id.apps.googleusercontent.com

# ── Email transaccional (Resend) ─────────────────────────────────
# Usado para enviar el código de restablecimiento de contraseña.
# Si RESEND_API_KEY falta, no se envía el correo (el código igual se guarda).
RESEND_API_KEY=re_...
RESEND_FROM=MarketWorks <no-reply@tudominio.com>

# ── Frontend ─────────────────────────────────────────────────────
# Soporta múltiples orígenes separados por coma para CORS:
# FRONTEND_URL=https://app.marketworks.cl,https://admin.marketworks.cl
FRONTEND_URL=http://localhost:3001

# ── Redis ────────────────────────────────────────────────────────
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# ── GraphQL ──────────────────────────────────────────────────────
# Poner en 1 para activar el Playground en /graphql
# Dejar vacío o en 0 en producción
GRAPHQL_PLAYGROUND=1

# ── Métricas Prometheus ──────────────────────────────────────────
METRICS_ENABLED=true

# ── AWS S3 (archivos) ────────────────────────────────────────────
AWS_S3_BUCKET=marketworks-files
AWS_ACCESS_KEY_ID=your-access-key-id
AWS_SECRET_ACCESS_KEY=your-secret-access-key
AWS_REGION=us-east-1

# ── Stripe (pagos) ───────────────────────────────────────────────
STRIPE_API_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...

# ── Sentry (error tracking) ──────────────────────────────────────
SENTRY_DSN=https://...@sentry.io/...
```

---

## Referencia Detallada

### Entorno

| Variable | Tipo | Requerido | Descripción |
|---|---|---|---|
| `NODE_ENV` | string | Sí | `development` / `production`. Controla CORS, Swagger, HSTS |
| `PORT` | number | No (def: 3000) | Puerto donde escucha el servidor |

### PostgreSQL

| Variable | Tipo | Requerido | Descripción |
|---|---|---|---|
| `POSTGRES_HOST` | string | ✅ | Host de la base de datos |
| `POSTGRES_PORT` | number | No (def: 5432) | Puerto PostgreSQL |
| `POSTGRES_USER` | string | ✅ | Usuario de la BD |
| `POSTGRES_PASSWORD` | string | ✅ | Contraseña de la BD |
| `POSTGRES_DB` | string | ✅ | Nombre de la base de datos |
| `POSTGRES_SSL` | boolean | No (def: false) | Activar SSL en producción con RDS/Cloud SQL |

### JWT

| Variable | Tipo | Requerido | Descripción |
|---|---|---|---|
| `JWT_SECRET` | string (≥32 chars) | ✅ | Secreto para firmar access tokens |
| `JWT_ACCESS_EXPIRATION` | string | No (def: 15m) | Expiración del access token. Ej: `15m`, `1h` |
| `JWT_REFRESH_SECRET` | string (≥32 chars) | ✅ | Secreto para firmar refresh tokens |
| `JWT_REFRESH_EXPIRATION` | string | No (def: 7d) | Expiración del refresh token. Ej: `7d`, `30d` |

> ⚠️ En producción, generar con: `openssl rand -hex 32`

### Google OAuth 2.0

| Variable | Tipo | Requerido | Descripción |
|---|---|---|---|
| `GOOGLE_CLIENT_ID` | string | Para OAuth | Client ID de Google Cloud Console. También se usa como audiencia permitida del idToken en `loginWithGoogle` |
| `GOOGLE_CLIENT_SECRET` | string | Para OAuth | Client Secret de Google Cloud Console |
| `GOOGLE_CALLBACK_URL` | string | Para OAuth | URL de callback registrada en Google. Ej: `https://api.marketworks.cl/auth/google/callback` |
| `GOOGLE_ALLOWED_AUDS` | string (csv) | Para login móvil | Client IDs adicionales permitidos como audiencia (`aud`) del idToken en `loginWithGoogle` (ej. client id web + android), separados por coma |

### Email transaccional (Resend)

Usado por el flujo de restablecimiento de contraseña (`requestPasswordReset`) para enviar el código por correo vía la API de Resend (`https://api.resend.com/emails`).

| Variable | Tipo | Requerido | Descripción |
|---|---|---|---|
| `RESEND_API_KEY` | string | Para enviar emails | API key de Resend. Si falta, el correo no se envía pero el código igual se guarda en el usuario |
| `RESEND_FROM` | string | No (def: `MarketWorks <onboarding@resend.dev>`) | Remitente del correo. Ej: `MarketWorks <no-reply@tudominio.com>` |

### Seguridad / CORS

| Variable | Tipo | Descripción |
|---|---|---|
| `FRONTEND_URL` | string | Origen(es) permitidos por CORS. Separar con coma para múltiples. En producción, usar el dominio real: `https://app.marketworks.cl` |

### GraphQL / Monitoreo

| Variable | Tipo | Descripción |
|---|---|---|
| `GRAPHQL_PLAYGROUND` | `1` / vacío | `1` activa el Playground de Apollo y la introspección. Vacío los desactiva (recomendado en producción) |
| `METRICS_ENABLED` | `true` / `false` | Activa las métricas built-in de Node.js en `/metrics` |

---

## Configuración en Producción (checklist)

- [ ] `NODE_ENV=production`
- [ ] `JWT_SECRET` y `JWT_REFRESH_SECRET` de mínimo 32 chars (generados con `openssl rand -hex 32`)
- [ ] `POSTGRES_SSL=true`
- [ ] `GRAPHQL_PLAYGROUND` vacío o `0`
- [ ] `FRONTEND_URL` apuntando al dominio real del frontend
- [ ] `STRIPE_API_KEY` usando clave live (`sk_live_...`)
- [ ] `SENTRY_DSN` configurado para recibir errores de producción
