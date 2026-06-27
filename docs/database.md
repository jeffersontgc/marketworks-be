# Modelo de Datos

Diagrama de entidades y relaciones del sistema.

---

## Diagrama Entidad-Relación (simplificado)

```
┌──────────┐       ┌──────────┐       ┌──────────────┐
│   Role   │──────<│   User   │>──────│     City     │
└──────────┘  1:N  └──────────┘  N:1  └──────────────┘
                       │                     │
                       │              ┌──────────────┐
                       │              │Municipality  │
                       │              └──────────────┘
              ┌────────┼────────┐
              │        │        │
         ┌────▼───┐ ┌──▼────┐ ┌▼──────────┐
         │UserDoc │ │Service│ │Subscription│
         └────────┘ └───────┘ └────────────┘
                       │
              ┌────────▼────────────────┐
              │        Booking          │
              │  client_id → User       │
              │  professional_id → User │
              └────────┬────────────────┘
                       │
              ┌────────▼────────┐
              │     Review      │
              │   UserReport    │
              └─────────────────┘

┌──────────┐       ┌──────────────┐
│   User   │──────<│ Conversation │>──── User
└──────────┘  1:N  └──────────────┘
                       │
                    Messages / Offers
```

---

## Tablas Principales

### `users`

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | bigint PK | ID interno (oculto en API) |
| `uuid` | uuid unique | Identificador público |
| `firstname` | varchar(100) | Nombre |
| `lastname` | varchar(100) | Apellido |
| `email` | varchar(255) unique | Correo electrónico |
| `password` | varchar(255) nullable | Hash bcrypt (nulo si OAuth) |
| `auth_provider` | varchar(20) | `'local'` \| `'google'` |
| `google_id` | varchar(255) nullable | ID de Google OAuth |
| `picture_profile` | varchar(512) | URL de foto de perfil |
| `role_id` | int FK → roles | Rol del usuario |
| `ban_type` | enum | `ACTIVE` \| `TEMPORARY` \| `PERMANENT` |
| `ban_until` | timestamp nullable | Fecha fin de ban temporal |
| `ban_reason` | text nullable | Motivo del ban |
| `is_verified` | boolean | Cuenta verificada |
| `handles_emergencies` | boolean | Profesional que atiende emergencias |
| `is_bilingual` | boolean | Profesional bilingüe |
| `languages` | text[] | Idiomas que habla |
| `city_id` | bigint FK nullable | Ciudad del usuario |
| `municipality_id` | bigint FK nullable | Municipio del usuario |
| `address` | varchar(255) nullable | Dirección |
| `work_type_id` | bigint FK nullable | Tipo de trabajo (solo profesionales) |
| `createdAt` | timestamp | Fecha de creación |
| `updatedAt` | timestamp | Última actualización |
| `deletedAt` | timestamp nullable | Soft delete |

### `roles`

| Columna | Tipo | Descripción |
|---|---|---|
| `id` | int PK | ID interno |
| `uuid` | uuid unique | Identificador público |
| `value` | enum | `ADMIN` \| `PROFESSIONAL` \| `CLIENT` |
| `name` | varchar(50) | Nombre descriptivo |
| `status` | boolean | Activo/Inactivo |

### `bookings`

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `client_id` | bigint FK → users | Cliente que reserva |
| `professional_id` | bigint FK → users | Profesional contratado |
| `service_id` | bigint FK → services | Servicio reservado |
| `status` | enum | `PENDING` \| `ACCEPTED` \| `IN_PROGRESS` \| `COMPLETED` \| `CANCELLED` |
| `scheduled_at` | timestamp | Fecha y hora acordada |
| `notes` | text nullable | Notas del cliente |

### `reviews`

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `booking_id` | bigint FK → bookings | Reserva evaluada |
| `client_id` | bigint FK → users | Quien escribe la reseña |
| `professional_id` | bigint FK → users | Quien recibe la reseña |
| `rating` | int (1-5) | Puntuación |
| `comment` | text nullable | Comentario |

---

## Convenciones de la BD

- **PK internas** (bigint `id`) nunca se exponen en la API — siempre se usa el **UUID** público
- **Soft Delete** en usuarios: el campo `deletedAt` marca la eliminación sin borrar el registro
- **Timestamps automáticos**: `createdAt` y `updatedAt` los gestiona TypeORM
- **UUID por defecto**: `gen_random_uuid()` generado en PostgreSQL

---

## Seeds de Base de Datos

Los datos iniciales se cargan con:

```bash
yarn db:seed
```

Esto ejecuta en orden:
1. `roles.seed.ts` — Crea los 3 roles (`ADMIN`, `PROFESSIONAL`, `CLIENT`)
2. `geographic.seed.ts` — Carga ciudades y municipios
3. `works.seed.ts` — Carga tipos de trabajo disponibles
