import * as bcrypt from 'bcrypt';
import source from '../../../ormconfig';
import { City } from '../../cities/entities/city.entity';
import { Municipality } from '../../municipalities/entities/municipality.entity';
import { Role } from '../../roles/entities/role.entity';
import { ServiceAttributeValue } from '../../services/entities/service-attribute-value.entity';
import { ServiceSchedule } from '../../services/entities/service-schedule.entity';
import { Service } from '../../services/entities/service.entity';
import { User } from '../../users/entities/user.entity';
import { ProfessionalCoverage } from '../../users/entities/professional-coverage.entity';
import { WorkAttributeOption } from '../../works/entities/work-attribute-option.entity';
import { WorkAttribute } from '../../works/entities/work-attribute.entity';
import { Work } from '../../works/entities/work.entity';
import {
  DayOfWeek,
  UserRole,
  VerificationStatus,
  WorkAttributeType,
} from '../../utils/enums';

const TOTAL_PROFESSIONALS = 100;
const SERVICES_PER_PROFESSIONAL = 3;
const SEED_EMAIL_DOMAIN = 'marketworks.test';
const SEED_KEY = 'popular-professional';
const LEGACY_SEED_KEY = 'populer-profecional';
const DEFAULT_PASSWORD = 'Demo123456';

const FIRST_NAMES = [
  'Mateo',
  'Santiago',
  'Sebastian',
  'Nicolas',
  'Gabriel',
  'Alejandro',
  'Valeria',
  'Camila',
  'Sofia',
  'Lucia',
  'Mariana',
  'Daniela',
  'Carlos',
  'Javier',
  'Fernando',
  'Andrea',
  'Paola',
  'Gabriela',
  'Roberto',
  'Miguel',
];

const LAST_NAMES = [
  'Lopez',
  'Martinez',
  'Garcia',
  'Rodriguez',
  'Hernandez',
  'Perez',
  'Gonzalez',
  'Castillo',
  'Mendoza',
  'Rivas',
  'Vargas',
  'Espinoza',
  'Morales',
  'Chavarria',
  'Sanchez',
  'Torres',
  'Reyes',
  'Aguilar',
  'Flores',
  'Romero',
];

const LANGUAGES = ['Español', 'Inglés', 'Portugués', 'Francés'];
const PRICE_TYPES = ['Precio fijo', 'Por hora', 'A convenir'];
const TEXT_VALUES = [
  'Atención detallada y garantía por escrito.',
  'Trabajo ordenado, puntual y con materiales de calidad.',
  'Servicio personalizado según el espacio y necesidad del cliente.',
  'Incluye diagnóstico inicial y recomendaciones claras.',
];
const WEEK_DAYS = [
  DayOfWeek.MONDAY,
  DayOfWeek.TUESDAY,
  DayOfWeek.WEDNESDAY,
  DayOfWeek.THURSDAY,
  DayOfWeek.FRIDAY,
  DayOfWeek.SATURDAY,
  DayOfWeek.SUNDAY,
];

type AttributeForSeed = Pick<WorkAttribute, 'id' | 'key' | 'type'> & {
  options?: Pick<WorkAttributeOption, 'value'>[];
};

export function buildDemoEmail(index: number): string {
  return `${SEED_KEY}+${String(index).padStart(3, '0')}@${SEED_EMAIL_DOMAIN}`;
}

export function buildServiceTitle(
  workName: string,
  professionalIndex: number,
  serviceIndex: number,
): string {
  return `${workName} especializado #${String(professionalIndex).padStart(3, '0')}-${String(serviceIndex).padStart(2, '0')}`;
}

export function pickAttributeValue(
  attribute: AttributeForSeed,
  seed: number,
): Partial<ServiceAttributeValue> {
  const options = attribute.options ?? [];

  if (attribute.type === WorkAttributeType.BOOLEAN) {
    return { valueBool: seed % 3 !== 1 };
  }

  if (attribute.type === WorkAttributeType.NUMBER) {
    return { valueNumber: 3 + (seed % 12) };
  }

  if (attribute.type === WorkAttributeType.TEXT) {
    return { valueText: TEXT_VALUES[seed % TEXT_VALUES.length] };
  }

  if (attribute.type === WorkAttributeType.SINGLE_SELECT && options.length) {
    return { optionValues: [options[seed % options.length].value] };
  }

  if (attribute.type === WorkAttributeType.MULTI_SELECT && options.length) {
    const count = Math.min(options.length, 2 + (seed % 2));
    const values = Array.from({ length: count }, (_, offset) => {
      return options[(seed + offset) % options.length].value;
    });
    return { optionValues: [...new Set(values)] };
  }

  return {};
}

function buildServiceDescription(workName: string, serviceIndex: number): string {
  const focus = [
    'diagnostico, ejecucion y seguimiento',
    'atencion a domicilio con agenda flexible',
    'soluciones completas para hogares y negocios',
  ][(serviceIndex - 1) % SERVICES_PER_PROFESSIONAL];

  return `Servicio profesional de ${workName.toLowerCase()} con ${focus}. Incluye comunicacion clara, presupuesto antes de iniciar y cierre ordenado del trabajo.`;
}

function buildSchedules(serviceId: number): Partial<ServiceSchedule>[] {
  return WEEK_DAYS.map((dayOfWeek, index) => {
    const enabled = index < 6;
    return {
      serviceId,
      dayOfWeek,
      enabled,
      startTime: enabled ? '08:00' : undefined,
      endTime: enabled ? (index === 5 ? '13:00' : '17:00') : undefined,
    };
  });
}

async function loadRequiredData() {
  const role = await source.getRepository(Role).findOne({
    where: { value: UserRole.PROFESSIONAL },
  });
  if (!role) throw new Error('Debe ejecutar primero el seeder de roles.');

  const works = await source.getRepository(Work).find({ order: { name: 'ASC' } });
  if (works.length === 0) throw new Error('Debe ejecutar primero el seeder de trabajos.');

  const cities = await source.getRepository(City).find({
    relations: { municipalities: true },
    order: { name: 'ASC' },
  });
  if (cities.length === 0) {
    throw new Error('Debe ejecutar primero el seeder de ciudades y municipios.');
  }

  const attributes = await source.getRepository(WorkAttribute).find({
    relations: { options: true },
    order: { sortOrder: 'ASC' },
  });
  const attrsByWorkId = new Map<number, WorkAttribute[]>();
  for (const attr of attributes) {
    const list = attrsByWorkId.get(attr.workId) ?? [];
    list.push(attr);
    attrsByWorkId.set(attr.workId, list);
  }

  return { role, works, cities, attrsByWorkId };
}

async function clearExistingDemoProfessionals(): Promise<void> {
  await source.query(
    `DELETE FROM "reviews"
      WHERE "booking_id" IN (
        SELECT "id" FROM "bookings" WHERE "description" LIKE $1
      )`,
    ['popular-bookings:%'],
  );
  await source.query('DELETE FROM "bookings" WHERE "description" LIKE $1', [
    'popular-bookings:%',
  ]);
  await source.query('DELETE FROM "users" WHERE "email" LIKE $1', [
    `${SEED_KEY}+%@${SEED_EMAIL_DOMAIN}`,
  ]);
  await source.query('DELETE FROM "users" WHERE "email" LIKE $1', [
    `${LEGACY_SEED_KEY}+%@${SEED_EMAIL_DOMAIN}`,
  ]);
}

async function createProfessional(
  index: number,
  role: Role,
  work: Work,
  city: City,
  municipality: Municipality,
  password: string,
): Promise<User> {
  const firstname = FIRST_NAMES[(index - 1) % FIRST_NAMES.length];
  const lastname = LAST_NAMES[(index - 1) % LAST_NAMES.length];
  const isBilingual = index % 4 === 0;

  return source.getRepository(User).save(
    source.getRepository(User).create({
      firstname,
      lastname,
      email: buildDemoEmail(index),
      password,
      phone: `+505 8${String(1000000 + index).slice(1)}`,
      description: `${firstname} ${lastname} ofrece servicios profesionales de ${work.name.toLowerCase()} con experiencia comprobada, trato formal y cobertura local.`,
      pictureProfile: `https://api.dicebear.com/8.x/initials/png?seed=${firstname}-${lastname}-${index}`,
      roleId: role.id,
      role,
      workTypeId: work.id,
      workType: work,
      cityId: city.id,
      city,
      municipalityId: municipality.id,
      municipality,
      latitude: 12.1 + (index % 20) * 0.01,
      longitude: -86.3 - (index % 20) * 0.01,
      isVerified: true,
      verificationStatus: VerificationStatus.VERIFIED,
      handlesEmergencies: index % 3 === 0,
      isBilingual,
      languages: isBilingual ? ['Español', LANGUAGES[index % LANGUAGES.length]] : ['Español'],
    }),
  );
}

async function createCoverage(user: User, municipality: Municipality): Promise<void> {
  await source.getRepository(ProfessionalCoverage).save(
    source.getRepository(ProfessionalCoverage).create({
      professionalId: user.id,
      user,
      allCoverage: true,
      label: `Cobertura ${municipality.name}`,
      latitude: user.latitude,
      longitude: user.longitude,
      radiusKm: 18,
    }),
  );
}

async function createServices(
  professional: User,
  work: Work,
  professionalIndex: number,
  attributes: WorkAttribute[],
): Promise<void> {
  const serviceRepo = source.getRepository(Service);
  const scheduleRepo = source.getRepository(ServiceSchedule);
  const attrValueRepo = source.getRepository(ServiceAttributeValue);

  for (let serviceIndex = 1; serviceIndex <= SERVICES_PER_PROFESSIONAL; serviceIndex += 1) {
    const priceType = PRICE_TYPES[(professionalIndex + serviceIndex) % PRICE_TYPES.length];
    const service = await serviceRepo.save(
      serviceRepo.create({
        professionalId: professional.id,
        professional,
        workId: work.id,
        work,
        title: buildServiceTitle(work.name, professionalIndex, serviceIndex),
        description: buildServiceDescription(work.name, serviceIndex),
        iconUrl: work.iconUrl,
        priceType,
        basePrice: priceType === 'A convenir' ? undefined : 450 + professionalIndex * 15 + serviceIndex * 75,
        currency: 'NIO',
        isActive: true,
      }),
    );

    await scheduleRepo.save(
      buildSchedules(service.id).map((schedule) => scheduleRepo.create(schedule)),
    );

    const values = attributes.map((attribute, attrIndex) => {
      const picked = pickAttributeValue(attribute, professionalIndex + serviceIndex + attrIndex);
      return attrValueRepo.create({
        serviceId: service.id,
        service,
        attributeId: attribute.id,
        attribute,
        attributeKey: attribute.key,
        ...picked,
      });
    });
    if (values.length) await attrValueRepo.save(values);
  }
}

export async function runPopularProfessionalSeed(): Promise<void> {
  await source.initialize();

  try {
    const { role, works, cities, attrsByWorkId } = await loadRequiredData();
    const password = await bcrypt.hash(DEFAULT_PASSWORD, 10);

    await clearExistingDemoProfessionals();

    for (let index = 1; index <= TOTAL_PROFESSIONALS; index += 1) {
      const work = works[(index - 1) % works.length];
      const city = cities[(index - 1) % cities.length];
      const municipalities = city.municipalities ?? [];
      const municipality = municipalities[(index - 1) % municipalities.length];
      if (!municipality) {
        throw new Error(`La ciudad ${city.name} no tiene municipios cargados.`);
      }

      const professional = await createProfessional(index, role, work, city, municipality, password);
      await createCoverage(professional, municipality);
      await createServices(
        professional,
        work,
        index,
        attrsByWorkId.get(work.id) ?? [],
      );

      if (index % 10 === 0) {
        console.log(`Creados ${index}/${TOTAL_PROFESSIONALS} profesionales demo...`);
      }
    }

    console.log(
      `✅ Seeder ${SEED_KEY}: ${TOTAL_PROFESSIONALS} profesionales y ${TOTAL_PROFESSIONALS * SERVICES_PER_PROFESSIONAL} servicios creados.`,
    );
    console.log(`Contraseña demo para todos: ${DEFAULT_PASSWORD}`);
  } catch (error: any) {
    console.error(`Error en seed ${SEED_KEY}:`, error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

if (require.main === module) {
  void runPopularProfessionalSeed();
}
