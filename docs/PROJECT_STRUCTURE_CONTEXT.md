# Contexto de Arquitectura Avanzada y Estructura del Proyecto — MarketWorks

Este documento sirve como referencia técnica exhaustiva y guía contextual de la arquitectura implementada en el backend de **MarketWorks**. Describe al detalle la estructura de directorios, el modelo de datos, la configuración global y el flujo de migraciones, alineados con el estándar arquitectónico del proyecto.

---

## 1. Stack Tecnológico y Requisitos Globales

El backend está desarrollado sobre **NestJS 11.0.1** y TypeScript, configurado bajo las siguientes especificaciones:

*   **API**: GraphQL mediante **Apollo Server** en enfoque **Code-First**. El esquema de GraphQL se autogenera en `src/schema.graphql` a partir de los decoradores `@ObjectType()`, `@InputType()`, `@ArgsType()`, `@Query()` y `@Mutation()`.
*   **Documentación REST (Swagger)**: Swagger UI disponible en `/api/docs` para la exploración de todos los endpoints REST interactivos (Google OAuth, Webhooks de Stripe, etc.).
*   **Base de datos**: **PostgreSQL** administrado mediante el ORM **TypeORM**.
*   **Caché**: Redis a través de `cache-manager` y `cache-manager-redis-yet` para optimizar consultas repetitivas de solo lectura.
*   **Colas de Procesamiento**: Redis-backed queues usando **BullMQ** (`@nestjs/bullmq` y `bullmq`) para procesar de forma asíncrona eventos pesados como el registro de auditorías financieras, notificaciones masivas y la sincronización de webhooks de Stripe.
*   **Seguridad**: `ValidationPipe` global que limpia y transforma los DTOs de entrada y bloquea propiedades no permitidas (`whitelist: true`, `forbidNonWhitelisted: true`).

---

## 2. Estructura de Carpetas del Repositorio

El proyecto se divide de forma estricta entre la infraestructura global y los módulos de negocio independientes (Features).

```
src/
├── app.module.ts                   # Módulo raíz que unifica la configuración global y los módulos feature.
├── app.controller.ts               # Controlador HTTP raíz para health check y servicios REST básicos.
├── app.service.ts                  # Lógica para el controlador raíz.
├── main.ts                         # Bootstrap de NestJS con configuración de rawBody, cookie-parser, pipes globales y puertos.
├── schema.graphql                  # Schema GraphQL autogenerado (no editar a mano).
│
├── config/                         # Configuración centralizada de variables de entorno.
│   └── index.ts                    # registerAs('config', ...) — mapeo tipado y agrupado por servicio (JWT dual-token y Google OAuth).
│
├── database/                       # Infraestructura de la base de datos PostgreSQL.
│   ├── database.module.ts          # Módulo que expone la conexión asíncrona de TypeORM.
│   ├── migrations/                 # Lote de 36 migraciones modulares ejecutadas por orden de dependencia.
│   └── seeds/                      # Scripts de poblamiento de base de datos.
│       ├── roles.seed.ts           # Seeder de los 3 roles del sistema (ADMIN, PROFESSIONAL, CLIENT).
│       ├── geographic.seed.ts      # Seeder transaccional de departamentos y municipios de Nicaragua.
│       ├── works.seed.ts           # Seeder transaccional de las 67 profesiones/oficios de MarketWorks.
│       ├── work-attributes.seed.ts # Seeder del registro de atributos especializados por oficio.
│       ├── subscription-test.seed.ts # Seeder de suscripción de prueba (datos de desarrollo).
│       └── fix-attribute-labels.ts # Script utilitario para normalizar etiquetas de atributos.
│
├── utils/                          # Constantes, tipos, enums y modelos de respuesta global.
│   ├── enums.ts                    # Todos los enums de base de datos registrados para GraphQL y TypeORM.
│   └── models/
│       └── success.ts              # Clase SuccessResponse para el retorno estandarizado de mutations.
│
└── [feature-name]/                 # Módulos de negocio (Features) independientes.
    ├── [feature-name].module.ts    # Archivo de módulo NestJS del recurso.
    ├── entities/                   # Entidades TypeORM duales (mapeadas a tablas SQL y GraphQL ObjectTypes).
    ├── dto/                        # DTOs de entrada (Create[Feature]Input, Update[Feature]Input, etc.).
    ├── models/                     # Modelos y shapes de salida GraphQL (ej. respuestas de paginación o AuthResponse).
    ├── services/                   # Servicios de NestJS que encapsulan la lógica de negocio y transacciones.
    └── resolvers/                  # Resolvers GraphQL (Queries, Mutations y ResolveFields).
```

---

## 3. Guía de Convención de Nomenclatura

Para mantener consistencia absoluta en el código, se aplican las siguientes reglas:

| Elemento | Convención | Ejemplo |
|---|---|---|
| Directorio de Módulo | `kebab-case` | `src/user-docs/` |
| Nombre de Módulo NestJS | `PascalCase + Module` | `UsersModule` |
| Archivo de Entidad | `kebab-case.entity.ts` | `professional-coverage.entity.ts` |
| Nombre de Clase de Entidad | `PascalCase` | `ProfessionalCoverage` |
| Tabla en Base de Datos | `snake_case` plural | `professional_coverages` |
| Columna en Base de Datos | `snake_case` | `stripe_customer_id` |
| Propiedad TypeScript | `camelCase` | `stripeCustomerId` |
| Resolver GraphQL | `PascalCase + Resolver` | `ServicesResolver` |

---

## 4. Análisis Detallado del Modelo de Datos (33 Tablas en 12 Módulos)

El esquema relacional de la base de datos se ha agrupado lógicamente en 12 módulos independientes dentro de la carpeta `src/`. Cada entidad cuenta con un identificador numérico interno (`id` autoincremental de tipo `bigint` para búsquedas indexadas y joins eficientes) y un identificador UUID público (`uuid` de tipo `uuid` autogenerado por base de datos) expuesto en la capa GraphQL para protección de IDs internos.

### A. Módulo `auth` (Autenticación y Sesiones)
Maneja el registro, inicio de sesión y renovación de credenciales del sistema de forma segura.
*   **Seguridad**:
    *   **Login local**: Con hasheo de contraseñas mediante `bcrypt` y firma de par de tokens (Access Token corto y Refresh Token de larga duración almacenado en cookies `httpOnly` seguras).
    *   **Google OAuth 2.0**: Integración a nivel REST (`/auth/google` y `/auth/google/callback`) usando las estrategias nativas de `passport` y `passport-google-oauth20` para verificar perfiles y vincularlos a cuentas existentes de forma segura.
    *   **Google desde la app móvil (idToken)**: Mutation GraphQL `loginWithGoogle(idToken)` que verifica el idToken de expo-auth-session contra `tokeninfo` de Google, valida la audiencia (`GOOGLE_CLIENT_ID` + `GOOGLE_ALLOWED_AUDS`) y reutiliza el upsert de `googleLogin()`.
    *   **Restablecimiento de contraseña por código**: `requestPasswordReset` genera un código de 6 dígitos (hash bcrypt + expiración de 15 min) y lo envía por email vía Resend; `resetPassword` lo valida y actualiza la contraseña. Solo para cuentas locales. Las tres mutations nuevas usan `GqlThrottlerGuard` + `@Throttle({ auth: {} })`.

### B. Módulo `roles` (Roles del Sistema)
Maneja los tipos de acceso o privilegios que un usuario puede tener en la plataforma.
*   **Entidades**:
    *   `Role` (`roles`): Almacena los roles únicos predefinidos de la plataforma (ADMIN, PROFESSIONAL, CLIENT) y su estado de activación.

### C. Módulo `cities` (Departamentos / Regiones Autónomas)
Catálogo de los 17 departamentos/regiones de Nicaragua.
*   **Entidades**:
    *   `City` (`cities`): Nombre único del departamento y relación `@OneToMany` hacia municipios.

### D. Módulo `municipalities` (Municipios)
Catálogo de todos los municipios dependientes de cada departamento.
*   **Entidades**:
    *   `Municipality` (`municipalities`): Nombre del municipio y relación `@ManyToOne` hacia su ciudad/departamento.

### E. Módulo `works` (Categorías, Oficios Globales y Atributos Especializados)
Maneja el catálogo general de oficios que un profesional puede registrar. Consta de 67 profesiones/oficios detallados para una excelente cobertura de mercado. Además aloja el **motor de atributos especializados por oficio**.
*   **Entidades**:
    *   `Work` (`works`): Almacena el nombre único del oficio (ej: "Plomero", "Abogado Penalista"), descripción y URL del ícono representativo.
    *   `WorkAttribute` (`work_attributes`): Registro/definición de un atributo configurable por oficio (clave, etiqueta, tipo `SINGLE_SELECT`/`MULTI_SELECT`/`BOOLEAN`/`NUMBER`/`TEXT`, unidad, si es filtrable y dependencias condicionales entre atributos).
    *   `WorkAttributeOption` (`work_attribute_options`): Opciones disponibles para atributos de tipo select.
*   **Relación**:
    *   Una categoría de trabajo `Work` tiene una relación de uno a muchos (`@OneToMany`) con la entidad `User` (un profesional puede tener un oficio principal) y con `WorkAttribute`.

> **Motor de atributos especializados (work-attributes engine)**: `WorkAttribute` + `WorkAttributeOption` conforman el *registro* de qué campos existen para cada oficio, y `ServiceAttributeValue` (módulo `services`) almacena los *valores* que cada servicio asigna. Esto alimenta tanto el formulario dinámico de creación de servicios como los filtros facetados de la query `services` (`attributeFilters`, `numericFilters`, `booleanFilters`, con índice GIN sobre `option_values`).

### F. Módulo `users` (Gestión Unificada de Cuentas y Documentación)
Módulo central que unifica a los clientes y a los profesionales bajo una misma tabla para simplificar la autenticación, con control estricto de bajas temporales o permanentes.
*   **Entidades**:
    *   `User` (`users`): Datos principales del usuario (nombres, teléfono nullable, email único, password nullable, bandera de verificación, idiomas, control de ban/sanciones, `authProvider` para diferenciar login local de Google, y `googleId`).
    *   `UserDoc` (`user_docs`): Soporte documental de identidad y competencias técnicas (ej: antecedentes penales, CV, certificaciones de salud).
    *   `ProfessionalCoverage` (`professional_coverages`): Scope de cobertura del profesional (cobertura total de la región de Granada o radial basada en coordenadas GPS y kilómetros).
    *   `UserNotificationSetting` (`user_notification_settings`): Configuración individual de privacidad del usuario para recibir alertas de mensería, reseñas o nuevos servicios.
    *   `UserBlock` (`user_blocks`): Registro de bloqueos mutuos entre usuarios para impedir interacciones.
    *   `UserAddress` (`user_addresses`): Direcciones guardadas del cliente (etiqueta, referencia, coordenadas GPS y bandera de dirección predeterminada) para asociarlas a una reserva.
*   **Relaciones**:
    *   `User` se conecta con `Work` (`@ManyToOne`) a través de la columna `work_type_id`.
    *   `User` se conecta con `Role` (`@ManyToOne`) a través de la columna `role_id`.
    *   `User` posee relaciones `@ManyToOne` hacia `City` (`city_id`) y `Municipality` (`municipality_id`).
    *   `User` posee relaciones `@OneToMany` hacia `UserDoc`, `ProfessionalCoverage`, `UserAddress` y `UserBlock`.
    *   `User` posee una relación de uno a uno (`@OneToOne`) con `UserNotificationSetting` configurada de forma inversa (la FK `user_id` reside físicamente en `user_notification_settings` para mantener la independencia en la creación de usuarios).

### C. Módulo `services` (Catálogo de Servicios de los Profesionales)
Contiene las ofertas o paquetes de trabajo estructurados creados por profesionales.
*   **Entidades**:
    *   `Service` (`services`): Define el título, descripción, tipo de precio (fijo, por hora, a convenir), precio base, moneda predeterminada (`NIO` por defecto) y estado de activación. También referencia opcionalmente a un oficio (`work_id`).
    *   `ServiceSchedule` (`service_schedules`): Horario semanal de disponibilidad del servicio (día de la semana, habilitado, hora de inicio/fin), único por servicio + día.
    *   `ServiceCoverage` (`service_coverages`): Tabla puente N:M entre `Service` y `ProfessionalCoverage` (zonas de cobertura asignadas al servicio).
    *   `ServiceAttributeValue` (`service_attribute_values`): Valores que el servicio asigna a los atributos de su oficio (opción(es), texto, número o booleano), único por servicio + atributo.
*   **Relaciones**:
    *   `Service` está asociado a `User` (`@ManyToOne`) a través de la columna `professional_id` (on delete cascade para limpiar el catálogo si el profesional es eliminado).
    *   `Service` tiene `@ManyToOne` opcional hacia `Work` (`work_id`) y relaciones `@OneToMany` hacia `ServiceSchedule` y `ServiceAttributeValue`.

### D. Módulo `bookings` (Contratos, Reseñas y Denuncias de Trabajo)
Controla el flujo de estados de una orden de trabajo, la reputación tras finalizarla y la mediación del administrador.
*   **Entidades**:
    *   `Booking` (`bookings`): Datos del contrato (fechas pactadas, direcciones, coordenadas GPS, costo total y estado).
    *   `Review` (`reviews`): Calificación por estrellas (1 al 5), comentario del cliente y la respuesta del profesional.
    *   `UserReport` (`user_reports`): Reportes de conducta o estafas entre usuarios vinculados opcionalmente al contrato donde ocurrió el incidente para auditoría de chats.
*   **Relaciones y Correcciones de Diseño**:
    *   **Corrección Uno a Uno**: A diferencia del diagrama de base de datos original (donde la tabla `bookings` referenciaba directamente a `reviews` y `conversations`, creando un bloqueo al intentar insertar una orden vacía), el diseño del backend reubica las claves foráneas en las tablas satélite. `Review` posee `@OneToOne` apuntando a `Booking` a través de `booking_id` en la tabla `reviews`.
    *   `Booking` se conecta a dos usuarios diferentes: `client` (`client_id` FK) y `professional` (`professional_id` FK), con restricción `on delete restrict` para no perder historiales financieros.
    *   `Booking` tiene `@ManyToOne` opcional hacia `Service` (`service_id`).

### E. Módulo `conversations` (Negociaciones y Salas de Chat)
Salas de chat privadas y transaccionales para la negociación del costo final de un servicio.
*   **Entidades**:
    *   `Conversation` (`conversations`): Vinculación estricta uno a uno con el contrato (`booking_id` de forma física en la tabla `conversations`).
    *   `Message` (`messages`): Mensaje textual o de tipo oferta interactiva (regateo) con montos y estados de aceptación.
    *   `MessageFile` (`message_files`): Enlaces a archivos adjuntos (imágenes, documentos) enviados dentro de la negociación.
*   **Relaciones**:
    *   `Conversation` tiene relación de muchos a uno con el cliente y el profesional.
    *   `Message` depende de `Conversation` (`conversation_id`) y del emisor `User` (`sender_id`).
    *   `MessageFile` pertenece a `Message` (`message_id`).

### F. Módulo `notifications` (Historial de Alertas)
Bandeja de entrada persistida para la campana de notificaciones.
*   **Entidades**:
    *   `Notification` (`notifications`): Título, mensaje descriptivo, tipo de notificación y un UUID de redirección para llevar al usuario a la vista adecuada al hacer clic.
*   **Relaciones**:
    *   Pertenece a un `User` (`user_id`). Está indexada por `user_id` e `is_read` para lecturas instantáneas.

### G. Módulo `subscriptions` (Pasarela de Pago Recurrente con Stripe)
Estado de membresías y recibos de los profesionales del sistema.
*   **Entidades**:
    *   `Subscription` (`subscriptions`): Sincronización del estado de Stripe (activo, cancelado, trialing, etc.), identificadores de cliente y suscripción, fechas de vigencia.
    *   `SubscriptionInvoice` (`subscription_invoices`): Recibos emitidos por Stripe vinculados al plan.
*   **Relaciones**:
    *   `Subscription` tiene relación uno a uno `@OneToOne` apuntando a `User` (`user_id` FK en la tabla `subscriptions`).
    *   `SubscriptionInvoice` tiene relación de muchos a uno `@ManyToOne` con `Subscription`.

### H. Módulo `analytics` (Métricas Desnormalizadas y Tablas de KPI)
Especialmente estructurado para alto rendimiento, dividiendo las estadísticas globales de administración y las específicas del profesional.
*   **Entidades**:
    *   `AnalyticsAdminFinancialsKpi` (`analytics_admin_financials_kpis`): Ingresos consolidados y cantidad de trabajos completados segmentados por tipo de oficio.
    *   `AnalyticsAdminSecurityAudit` (`analytics_admin_security_audits`): Registro acumulado de denuncias y bans por usuario.
    *   `AnalyticsAdminMarketplaceHealth` (`analytics_admin_marketplace_health`): Tasa de conversión y conteo total de usuarios registrados, servicios activos, chats y órdenes.
    *   `AnalyticsAdminSubscriptionsKpi` (`analytics_admin_subscriptions_kpis`): MRR (Monthly Recurring Revenue) y recaudación acumulada del SaaS.
    *   `AnalyticsProfessionalFinancial` (`analytics_professional_financials`): Ingresos del profesional e indicador mensual de cuota de trabajos (control del límite de 3 trabajos gratuitos mensuales para usuarios sin suscripción activa).
    *   `AnalyticsProfessionalConversion` (`analytics_professional_conversion`): Embudo de negociación en el chat (mensajes abiertos, ofertas enviadas, aceptadas y tasa de conversión).
    *   `AnalyticsProfessionalReputation` (`analytics_professional_reputation`): Calificación promedio acumulada, conteo de reviews y producto/servicio estrella.
    *   `AnalyticsProfessionalMonthly` (`analytics_professional_monthly`): Serie temporal por año/mes de ingresos (`earnedNio`) y trabajos completados del profesional (alimenta `professionalMonthlyTrend`).

## 5. Diseño y Flujo de las 36 Migraciones Modulares

Para garantizar la estabilidad del esquema en entornos compartidos y locales de base de datos sin depender de sincronizaciones automáticas (`synchronize: false`), las migraciones se han dividido de manera modular en **36 archivos independientes** ejecutados secuencialmente a través del timestamp en su nombre de archivo.

El orden de creación de tablas evita conflictos de integridad referencial (claves foráneas) al estructurar la base de datos de la siguiente manera:

```mermaid
graph TD
    enums[1. CreateEnums] --> works[2. CreateWorksTable]
    works --> cities_mun[3. CreateCitiesAndMunicipalitiesTable]
    cities_mun --> roles[4. CreateRolesTable]
    roles --> users[5. CreateUsersTable]
    users --> user_docs[6. CreateUserDocsTable]
    users --> coverages[7. CreateProfessionalCoveragesTable]
    users --> settings[8. CreateUserNotificationSettingsTable]
    users --> blocks[9. CreateUserBlocksTable]
    users --> services[10. CreateServicesTable]
    users & services --> bookings[11. CreateBookingsTable]
    bookings --> conversations[12. CreateConversationsTable]
    conversations --> messages[13. CreateMessagesTable]
    messages --> message_files[14. CreateMessageFilesTable]
    bookings --> reviews[15. CreateReviewsTable]
    users --> notifications[16. CreateNotificationsTable]
    bookings --> reports[17. CreateUserReportsTable]
    users --> subscriptions[18. CreateSubscriptionsTable]
    subscriptions --> invoices[19. CreateSubscriptionInvoicesTable]
    
    %% Analíticas
    works --> a_fin[20. CreateAnalyticsAdminFinancialsKpisTable]
    users --> a_sec[21. CreateAnalyticsAdminSecurityAuditsTable]
    marketplace[22. CreateAnalyticsAdminMarketplaceHealthTable]
    sub_kpis[23. CreateAnalyticsAdminSubscriptionsKpisTable]
    users --> ap_fin[24. CreateAnalyticsProfessionalFinancialsTable]
    users --> ap_conv[25. CreateAnalyticsProfessionalConversionTable]
    users & services --> ap_rep[26. CreateAnalyticsProfessionalReputationTable]
```

### Tabla Completa del Orden de Migraciones

| Archivo de Migración | Tabla / Elemento Creado | Dependencias de Claves Foráneas |
|---|---|---|
| `1719400000000-CreateEnums` | 8 Enums (`ban_status`, `booking_status`, etc.) | Ninguna |
| `1719400000010-CreateWorksTable` | Tabla `works` | Ninguna |
| `1719400000015-CreateCitiesAndMunicipalities` | Tablas `cities` y `municipalities` | `cities.id` |
| `1719400000018-CreateRolesTable` | Tabla `roles` y enum `user_role` | Ninguna |
| `1719400000020-CreateUsersTable` | Tabla `users` | `works.id`, `cities.id`, `municipalities.id`, `roles.id` |
| `1719400000030-CreateUserDocsTable` | Tabla `user_docs` | `users.id` |
| `1719400000040-CreateProfessionalCoveragesTable` | Tabla `professional_coverages` | `users.id` |
| `1719400000050-CreateUserNotificationSettingsTable` | Tabla `user_notification_settings` | `users.id` |
| `1719400000060-CreateUserBlocksTable` | Tabla `user_blocks` | `users.id` (bloqueador y bloqueado) |
| `1719400000070-CreateServicesTable` | Tabla `services` | `users.id` |
| `1719400000080-CreateBookingsTable` | Tabla `bookings` | `users.id` (cliente y pro), `services.id` |
| `1719400000090-CreateConversationsTable` | Tabla `conversations` | `users.id` (cliente y pro), `bookings.id` |
| `1719400000100-CreateMessagesTable` | Tabla `messages` | `conversations.id`, `users.id` |
| `1719400000110-CreateMessageFilesTable` | Tabla `message_files` | `messages.id` |
| `1719400000120-CreateReviewsTable` | Tabla `reviews` | `bookings.id`, `users.id` (cliente y pro) |
| `1719400000130-CreateNotificationsTable` | Tabla `notifications` | `users.id` |
| `1719400000140-CreateUserReportsTable` | Tabla `user_reports` | `users.id` (denunciante y denunciado), `bookings.id` |
| `1719400000150-CreateSubscriptionsTable` | Tabla `subscriptions` | `users.id` |
| `1719400000160-CreateSubscriptionInvoicesTable` | Tabla `subscription_invoices` | `subscriptions.id` |
| `1719400000170-CreateAnalyticsAdminFinancialsKpisTable` | Tabla `analytics_admin_financials_kpis` | `works.id` |
| `1719400000180-CreateAnalyticsAdminSecurityAuditsTable` | Tabla `analytics_admin_security_audits` | `users.id` |
| `1719400000190-CreateAnalyticsAdminMarketplaceHealthTable` | Tabla `analytics_admin_marketplace_health` | Ninguna |
| `1719400000200-CreateAnalyticsAdminSubscriptionsKpisTable` | Tabla `analytics_admin_subscriptions_kpis` | Ninguna |
| `1719400000210-CreateAnalyticsProfessionalFinancialsTable` | Tabla `analytics_professional_financials` | `users.id` |
| `1719400000220-CreateAnalyticsProfessionalConversionTable` | Tabla `analytics_professional_conversion` | `users.id` |
| `1719400000230-CreateAnalyticsProfessionalReputationTable` | Tabla `analytics_professional_reputation` | `users.id`, `services.id` |
| `1719400000240-AddUserVerificationStatus` | Enum `verification_status` + columna en `users` | `users` |
| `1719400000250-CreateAnalyticsProfessionalMonthlyTable` | Tabla `analytics_professional_monthly` | `users.id` |
| `1719400000260-CreateServiceSchedulesTable` | Tabla `service_schedules` + enum `service_schedules_day_of_week_enum` | `services.id` |
| `1719400000280-CreateServiceCoveragesTable` | Tabla puente `service_coverages` | `services.id`, `professional_coverages.id` |
| `1719400000290-CreateUserAddressesTable` | Tabla `user_addresses` | `users.id` |
| `1719400000300-AddBookingStartPin` | Columnas `start_pin` y `started_at` en `bookings` | `bookings` |
| `1719400000310-AddOnTheWayBookingStatus` | Agrega valor `ON_THE_WAY` al enum `booking_status` | `booking_status` |
| `1719400000320-AddBookingNotificationType` | Agrega valor `BOOKING` al enum `notification_type` | `notifications` |
| `1719400000330-CreateWorkAttributes` | Tablas `work_attributes`, `work_attribute_options`, `service_attribute_values` (+ enum `work_attributes_type_enum` y columna `work_id` en `services`) | `works.id`, `services.id` |
| `1719400000340-AddPasswordReset` | Columnas `password_reset_code` y `password_reset_expires` en `users` | `users` |

---

## 6. Instrucciones de Ejecución de Tareas del Ciclo de Vida

Para la administración del esquema y de la base de datos se cuenta con las siguientes operaciones:

1.  **Ejecutar Migraciones Pendientes**:
    ```bash
    yarn migrations:run
    ```
2.  **Revertir la Última Migración Ejecutada**:
    ```bash
    yarn migrations:revert
    ```
3.  **Ejecutar Seeders base (Roles + Geografía + Trabajos)**:
    ```bash
    yarn db:seed
    ```
    Ejecuta en orden `roles.seed.ts`, `geographic.seed.ts` y `works.seed.ts`.
4.  **Sembrar el registro de atributos por oficio**:
    ```bash
    yarn db:seed:work-attributes
    ```
5.  **Sembrar suscripción de prueba (desarrollo)**:
    ```bash
    yarn db:seed:subscription
    ```
6.  **Normalizar etiquetas de atributos (script utilitario)**:
    ```bash
    yarn db:fix:attribute-labels
    ```
7.  **Compilar el Proyecto**:
    ```bash
    yarn build
    ```
8.  **Iniciar Servidor en Modo Watch (Desarrollo)**:
    ```bash
    yarn start:dev
    ```

