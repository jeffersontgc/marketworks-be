# Estándar de Construcción de Módulos (NestJS)

Esta guía establece las directrices de arquitectura, nomenclatura y patrones de diseño del proyecto. Debe usarse como referencia para construir cualquier nuevo módulo en el backend.

---

## 📂 1. Estructura de Carpetas de un Módulo

Un módulo estándar debe estructurarse de la siguiente manera:

```
src/<nombre-modulo>/
├── <nombre-modulo>.module.ts       # Declaración del módulo NestJS
├── dto/                            # Parámetros de entrada e inputs
│   ├── create-<singular>.input.ts  # Input para creación (GQL/Swagger)
│   └── update-<singular>.input.ts  # Input para actualización (GQL/Swagger)
├── entities/                       # Tablas de Base de Datos (TypeORM)
│   └── <singular>.entity.ts        # Entidad principal
├── models/                         # Modelos de respuestas GQL (opcional)
├── resolvers/                      # Controladores GraphQL (Code-First)
│   └── <nombre-modulo>.resolver.ts
├── services/                       # Lógica de negocio
│   └── <nombre-modulo>.service.ts
└── tests/                          # Archivos de pruebas
```

---

## 🗄️ 2. Estándar de Entidades (TypeORM + GraphQL)

Toda entidad de base de datos debe cumplir con las siguientes directrices:
1. **Identificadores**:
   - `id`: Numérico (`bigint`), autoincremental, clave primaria interna. **Debe estar oculto** de la API (`@HideField()` en GraphQL y omitido en Swagger).
   - `uuid`: `UUIDv4`, autogenerado por la BD. Es la clave pública para cualquier búsqueda, relación o parámetro de ruta externa.
2. **Tablas**: Nombres en minúscula y plural (ej: `users`, `bookings`).
3. **Fechas**: Usar `createdAt`, `updatedAt` y `deletedAt` (para soft delete).
4. **Decoradores**: Debe integrar los decoradores de TypeORM (`@Entity`, `@Column`), GraphQL (`@ObjectType`, `@Field`) y Swagger (`@ApiProperty`).

### Plantilla de Entidad (`src/example/entities/example.entity.ts`)

```typescript
import { ObjectType, Field, HideField } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';

@Entity({ name: 'examples' })
@ObjectType()
export class Example {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  @HideField()
  id: number;

  @ApiProperty({ description: 'Identificador único UUID', example: 'd3b07384-d113-49c3-a5f1-831818274771' })
  @Column({ type: 'uuid', unique: true, default: () => 'gen_random_uuid()' })
  @Field(() => String)
  uuid: string;

  @ApiProperty({ description: 'Nombre descriptivo', example: 'Ejemplo Uno' })
  @Column({ type: 'varchar', length: 150 })
  @Field(() => String)
  name: string;

  @ApiProperty({ description: 'Estado activo' })
  @Column({ type: 'boolean', default: true })
  @Field(() => Boolean)
  status: boolean;

  @ApiProperty({ description: 'Fecha de creación' })
  @CreateDateColumn({ type: 'timestamp' })
  @Field(() => Date)
  createdAt: Date;

  @ApiProperty({ description: 'Fecha de actualización' })
  @UpdateDateColumn({ type: 'timestamp' })
  @Field(() => Date)
  updatedAt: Date;

  @DeleteDateColumn({ type: 'timestamp', nullable: true })
  @HideField()
  deletedAt?: Date;
}
```

---

## 📥 3. Estándar de DTOs e Inputs (Validation + GQL + Swagger)

Los DTOs e Inputs se usan tanto en GraphQL (con `@InputType`) como en REST (con `@Body`). Deben estar totalmente validados y documentados.

### Plantilla de Input (`src/example/dto/create-example.input.ts`)

```typescript
import { InputType, Field } from '@nestjs/graphql';
import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, Length } from 'class-validator';

@InputType()
export class CreateExampleInput {
  @ApiProperty({
    description: 'Nombre del ejemplo',
    example: 'Ejemplo A',
  })
  @IsNotEmpty()
  @IsString()
  @Length(3, 150)
  @Field(() => String)
  name: string;
}
```

---

## ⚙️ 4. Estándar de Servicios (Lógica de Negocio)

1. Utilizar inyección de repositorio TypeORM con `@InjectRepository`.
2. Lanzar excepciones nativas de NestJS (`NotFoundException`, `ConflictException`, etc.) ante anomalías.
3. El retorno de operaciones de escritura (`create`, `update`, `delete`) debe ser un `SuccessResponse` (que contiene `{ status: 'ok', uuid: ... }`).

### Plantilla de Servicio (`src/example/services/example.service.ts`)

```typescript
import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { Example } from '../entities/example.entity';
import { CreateExampleInput } from '../dto/create-example.input';
import { SuccessResponse } from '../../utils/models/success';

@Injectable()
export class ExampleService {
  constructor(
    @InjectRepository(Example)
    private readonly exampleRepo: Repository<Example>,
  ) {}

  async findOne(uuid: string): Promise<Example> {
    const example = await this.exampleRepo.findOne({ where: { uuid } });
    if (!example) throw new NotFoundException(`Ejemplo con UUID ${uuid} no encontrado`);
    return example;
  }

  async create(input: CreateExampleInput): Promise<SuccessResponse> {
    const newExample = this.exampleRepo.create({
      ...input,
      uuid: uuidv4(),
    });
    const saved = await this.exampleRepo.save(newExample);
    return { status: 'ok', uuid: saved.uuid };
  }
}
```

---

## 🌐 5. Estándar de Resolvers (GraphQL Code-First)

1. Heredar los resolvers de `@nestjs/graphql`.
2. Proteger las queries y mutations sensibles usando `@UseGuards(GqlAuthGuard)`.
3. Extraer el usuario logueado usando `@CurrentUser()`.

### Plantilla de Resolver (`src/example/resolvers/example.resolver.ts`)

```typescript
import { Resolver, Query, Mutation, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { ExampleService } from '../services/example.service';
import { Example } from '../entities/example.entity';
import { CreateExampleInput } from '../dto/create-example.input';
import { SuccessResponse } from '../../utils/models/success';
import { GqlAuthGuard } from '../../auth/guards/gql-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';
import { ValidatedUser } from '../../auth/strategies/jwt.strategy';

@Resolver(() => Example)
export class ExampleResolver {
  constructor(private readonly exampleService: ExampleService) {}

  @Query(() => Example, { name: 'example' })
  @UseGuards(GqlAuthGuard)
  async getExample(
    @Args('uuid') uuid: string,
    @CurrentUser() user: ValidatedUser, // Opcional si necesitas auditoría de quién consulta
  ): Promise<Example> {
    return this.exampleService.findOne(uuid);
  }

  @Mutation(() => SuccessResponse)
  @UseGuards(GqlAuthGuard)
  async createExample(
    @Args('input') input: CreateExampleInput,
  ): Promise<SuccessResponse> {
    return this.exampleService.create(input);
  }
}
```

---

## 🔒 6. Estándar de Controladores REST (si aplica)

Cuando el módulo deba exponer endpoints REST (ej. para cargas de archivos, Webhooks, etc.):
1. Decorar con `@ApiTags` y `@Controller`.
2. Proteger con `@UseGuards(JwtAuthGuard)` y `@ApiBearerAuth()`.
3. Documentar completamente con `@ApiOperation` y `@ApiResponse`.
4. Aplicar `@Throttle` en rutas sensibles de escritura.

```typescript
import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ExampleService } from './services/example.service';
import { CreateExampleInput } from './dto/create-example.input';
import { SuccessResponse } from '../utils/models/success';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

@ApiTags('Ejemplos')
@Controller('examples')
export class ExampleController {
  constructor(private readonly exampleService: ExampleService) {}

  @Post()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Throttle({ auth: {} }) // Límite de tasa para evitar ataques automatizados
  @ApiOperation({ summary: 'Crear un nuevo ejemplo' })
  @ApiBody({ type: CreateExampleInput })
  @ApiResponse({ status: 201, type: SuccessResponse })
  @ApiResponse({ status: 401, description: 'No autorizado' })
  async create(@Body() input: CreateExampleInput): Promise<SuccessResponse> {
    return this.exampleService.create(input);
  }
}
```

---

## 🧩 7. Estándar del Módulo NestJS (`*.module.ts`)

1. Declarar entidades en `TypeOrmModule.forFeature([Entity])`.
2. Registrar los resolvers, controladores y servicios necesarios.
3. Exportar el servicio si otros módulos necesitan inyectarlo.

### Plantilla de Módulo (`src/example/example.module.ts`)

```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Example } from './entities/example.entity';
import { ExampleService } from './services/example.service';
import { ExampleResolver } from './resolvers/example.resolver';

@Module({
  imports: [
    TypeOrmModule.forFeature([Example]),
  ],
  providers: [ExampleService, ExampleResolver],
  exports: [ExampleService], // Exportado para otros módulos
})
export class ExampleModule {}
```
