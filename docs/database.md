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
| `description` | text nullable | Biografía / descripción del perfil |
| `email` | varchar(255) unique | Correo electrónico |
| `password` | varchar(255) nullable | Hash bcrypt (nulo si OAuth) |
| `auth_provider` | varchar(20) | `'local'` \| `'google'` |
| `google_id` | varchar(255) nullable | ID de Google OAuth |
| `picture_profile` | varchar(512) nullable | URL de foto de perfil |
| `role_id` | bigint FK → roles | Rol del usuario |
| `ban_type` | enum `ban_status` | `ACTIVE` \| `TEMPORARY` \| `PERMANENT` |
| `ban_until` | timestamp nullable | Fecha fin de ban temporal |
| `ban_reason` | text nullable | Motivo del ban |
| `is_verified` | boolean | Cuenta verificada |
| `verification_status` | enum `verification_status` | `UNVERIFIED` \| `PENDING` \| `VERIFIED` \| `REJECTED` (default `UNVERIFIED`) |
| `handles_emergencies` | boolean | Profesional que atiende emergencias |
| `is_bilingual` | boolean | Profesional bilingüe |
| `languages` | text[] | Idiomas que habla |
| `latitude` | numeric(10,7) nullable | Latitud del usuario |
| `longitude` | numeric(10,7) nullable | Longitud del usuario |
| `city_id` | bigint FK nullable | Ciudad del usuario |
| `municipality_id` | bigint FK nullable | Municipio del usuario |
| `work_type_id` | bigint FK nullable | Tipo de trabajo (solo profesionales) |
| `password_reset_code` | varchar(255) nullable | Hash bcrypt del código de restablecimiento de contraseña (`@HideField`, no expuesto en GraphQL) |
| `password_reset_expires` | timestamp nullable | Expiración del código de restablecimiento (15 min) (`@HideField`, no expuesto en GraphQL) |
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
| `service_id` | bigint FK → services nullable | Servicio reservado |
| `title` | varchar(255) | Título de la reserva |
| `status` | enum `booking_status` | `PENDING` \| `ACCEPTED` \| `ON_THE_WAY` \| `IN_PROGRESS` \| `COMPLETED` \| `CANCELLED` |
| `description` | text | Descripción del trabajo |
| `scheduled_at` | timestamp | Fecha y hora acordada |
| `address` | text nullable | Dirección del trabajo |
| `latitude` / `longitude` | numeric(10,7) nullable | Coordenadas GPS |
| `total_price` | numeric(10,2) nullable | Costo total |
| `start_pin` | varchar(6) nullable | PIN de 6 dígitos para iniciar el trabajo (`startBookingWithPin`) |
| `started_at` | timestamp nullable | Momento en que se inició el trabajo |

### `reviews`

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `booking_id` | bigint FK → bookings | Reserva evaluada |
| `client_id` | bigint FK → users | Quien escribe la reseña |
| `professional_id` | bigint FK → users | Quien recibe la reseña |
| `rating` | int (1-5) | Puntuación |
| `comment` | text nullable | Comentario |

### `user_addresses`

Direcciones guardadas del usuario (cliente) para asociarlas a una reserva.

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `user_id` | bigint FK → users (ON DELETE CASCADE) | Dueño de la dirección |
| `label` | varchar(100) nullable | Etiqueta (ej: "Casa", "Oficina") |
| `reference` | text nullable | Referencia / indicaciones |
| `latitude` / `longitude` | numeric(10,7) | Coordenadas GPS |
| `is_default` | boolean | Dirección predeterminada |
| `deletedAt` | timestamp nullable | Soft delete |

### `service_schedules`

Horario semanal de disponibilidad de un servicio (único por `service_id` + `day_of_week`).

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `service_id` | bigint FK → services (ON DELETE CASCADE) | Servicio |
| `day_of_week` | enum `service_schedules_day_of_week_enum` | `MONDAY` … `SUNDAY` |
| `enabled` | boolean | Día habilitado |
| `start_time` / `end_time` | varchar(5) nullable | Horas en formato `HH:MM` |

### `service_coverages`

Tabla puente N:M entre servicios y coberturas del profesional.

| Columna | Tipo | Descripción |
|---|---|---|
| `service_id` | bigint FK → services (ON DELETE CASCADE) | Servicio |
| `coverage_id` | bigint FK → professional_coverages (ON DELETE CASCADE) | Cobertura asociada |
| PK compuesta | (`service_id`, `coverage_id`) | — |

### `work_attributes`

Registro de atributos configurables por oficio (motor de atributos especializados). Único por `work_id` + `key`.

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `work_id` | bigint FK → works (ON DELETE CASCADE) | Oficio dueño del atributo |
| `key` | varchar(80) | Clave estable del atributo |
| `label` | varchar(200) | Etiqueta mostrada |
| `type` | enum `work_attributes_type_enum` | `SINGLE_SELECT` \| `MULTI_SELECT` \| `BOOLEAN` \| `NUMBER` \| `TEXT` |
| `help_text` | varchar(255) nullable | Texto de ayuda |
| `unit` | varchar(30) nullable | Unidad (ej: "m²", "km") |
| `is_filterable` | boolean | Se usa en filtros facetados |
| `sort_order` | int | Orden de presentación |
| `depends_on_key` / `depends_on_value` | varchar(80) nullable | Dependencia condicional entre atributos |

> Nota: la tabla `services` gana la columna `work_id` (FK → works, ON DELETE SET NULL) en esta misma migración, que define qué atributos aplican a cada servicio.

### `work_attribute_options`

Opciones de los atributos de tipo `SINGLE_SELECT` / `MULTI_SELECT`.

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `attribute_id` | bigint FK → work_attributes (ON DELETE CASCADE) | Atributo dueño |
| `value` | varchar(80) | Valor almacenado |
| `label` | varchar(120) | Etiqueta mostrada |
| `sort_order` | int | Orden de presentación |

### `service_attribute_values`

Valores concretos que un servicio asigna a los atributos de su oficio. Único por `service_id` + `attribute_id`.

| Columna | Tipo | Descripción |
|---|---|---|
| `uuid` | uuid PK | Identificador |
| `service_id` | bigint FK → services (ON DELETE CASCADE) | Servicio |
| `attribute_id` | bigint FK → work_attributes (ON DELETE CASCADE) | Atributo |
| `attribute_key` | varchar(80) | Clave del atributo (desnormalizada) |
| `option_values` | text[] nullable | Valores seleccionados (índice GIN para filtrado facetado) |
| `value_text` | text nullable | Valor de texto |
| `value_number` | numeric(12,2) nullable | Valor numérico |
| `value_bool` | boolean nullable | Valor booleano |

---

### `support_tickets`

Solicitudes de soporte de clientes y profesionales. `is_pro` se congela al crear (prioridad de cola: `is_pro DESC, created_at ASC`). Guarda `assigned_to_id` (agente), `conversation_id` (chat SUPPORT), `first_response_at`, `resolved_at` y `rating` (1–5, cierra el ticket). Enums: `support_ticket_status` (OPEN/IN_PROGRESS/RESOLVED/CLOSED) y `support_ticket_category` (PAYMENTS/ACCOUNT/BOOKINGS/VERIFICATION/OTHER).

### `support_faqs`

Preguntas frecuentes de la pantalla Soporte del app: `question`, `answer`, `audience` (`faq_audience`: ALL/CLIENT/PROFESSIONAL), `sort_order`, `is_active`. CRUD desde el console.

> Nota: `conversations.booking_id` es **nullable** y la columna `type` (`conversation_type`: SERVICE/SUPPORT) distingue los chats de soporte. Las conversaciones de soporte se conservan como respaldo permanente.

## Enums de PostgreSQL

Además de los enums de base (`ban_status`, `booking_status`, `user_role` — incluye `SUPPORT` —, `verification_status`, etc.), el motor de atributos y horarios agrega:

| Enum | Valores |
|---|---|
| `work_attributes_type_enum` (`WorkAttributeType`) | `SINGLE_SELECT`, `MULTI_SELECT`, `BOOLEAN`, `NUMBER`, `TEXT` |
| `service_schedules_day_of_week_enum` (`DayOfWeek`) | `MONDAY`, `TUESDAY`, `WEDNESDAY`, `THURSDAY`, `FRIDAY`, `SATURDAY`, `SUNDAY` |
| `support_ticket_status` / `support_ticket_category` / `faq_audience` / `conversation_type` | Sistema de soporte (ver arriba) |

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
