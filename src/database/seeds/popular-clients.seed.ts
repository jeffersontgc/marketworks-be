import * as bcrypt from 'bcrypt';
import source from '../../../ormconfig';
import { City } from '../../cities/entities/city.entity';
import { Municipality } from '../../municipalities/entities/municipality.entity';
import { Role } from '../../roles/entities/role.entity';
import { UserAddress } from '../../users/entities/user-address.entity';
import { User } from '../../users/entities/user.entity';
import { UserRole, VerificationStatus } from '../../utils/enums';

const TOTAL_CLIENTS = 500;
const GRANADA_CLIENTS = 300;
const SEED_KEY = 'popular-clients';
const SEED_EMAIL_DOMAIN = 'marketworks.test';
const DEFAULT_PASSWORD = 'Demo123456';

const FIRST_NAMES = [
  'Ana',
  'Maria',
  'Jose',
  'Luis',
  'Carmen',
  'Rosa',
  'Juan',
  'Pedro',
  'Lucia',
  'Sofia',
  'Daniel',
  'Elena',
  'Mario',
  'Claudia',
  'Oscar',
  'Patricia',
  'Diego',
  'Valeria',
  'Kevin',
  'Adriana',
];

const LAST_NAMES = [
  'Alvarez',
  'Bermudez',
  'Castro',
  'Duarte',
  'Espinoza',
  'Fonseca',
  'Gomez',
  'Herrera',
  'Ibarra',
  'Jimenez',
  'Lacayo',
  'Mairena',
  'Navarro',
  'Ortega',
  'Palacios',
  'Quintana',
  'Ruiz',
  'Solorzano',
  'Tellez',
  'Urbina',
];

const ADDRESS_LABELS = ['Casa', 'Trabajo', 'Casa familiar', 'Apartamento'];
const REFERENCES = [
  'porton negro, dos cuadras al lago',
  'frente a la pulperia principal',
  'casa esquinera con verja blanca',
  'contiguo a la iglesia del barrio',
  'segunda entrada, calle adoquinada',
  'cerca del parque central',
  'porton verde con timbre',
  'detras del mercado municipal',
];

export function buildClientDemoEmail(index: number): string {
  return `${SEED_KEY}+${String(index).padStart(3, '0')}@${SEED_EMAIL_DOMAIN}`;
}

export function shouldPreferGranada(index: number): boolean {
  return index <= GRANADA_CLIENTS;
}

export function getAddressCountForClient(index: number): number {
  return 2 + (index % 3);
}

function coordinateNear(base: number, index: number, offset: number): number {
  return Number((base + ((index * 13 + offset * 7) % 80) / 10000).toFixed(7));
}

async function loadRequiredData() {
  const role = await source.getRepository(Role).findOne({
    where: { value: UserRole.CLIENT },
  });
  if (!role) throw new Error('Debe ejecutar primero el seeder de roles.');

  const cities = await source.getRepository(City).find({
    relations: { municipalities: true },
    order: { name: 'ASC' },
  });
  if (cities.length === 0) {
    throw new Error('Debe ejecutar primero el seeder de ciudades y municipios.');
  }

  const granada = cities.find((city) => city.name === 'Granada');
  if (!granada || !granada.municipalities?.length) {
    throw new Error('No se encontro Granada con municipios cargados.');
  }

  const allMunicipalities = cities.flatMap((city) =>
    (city.municipalities ?? []).map((municipality) => ({ city, municipality })),
  );
  if (allMunicipalities.length === 0) {
    throw new Error('No hay municipios cargados.');
  }

  return { role, cities, granada, allMunicipalities };
}

async function clearExistingDemoClients(): Promise<void> {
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
}

function pickCityAndMunicipality(
  index: number,
  granada: City,
  allMunicipalities: { city: City; municipality: Municipality }[],
): { city: City; municipality: Municipality } {
  if (shouldPreferGranada(index)) {
    const municipalities = granada.municipalities ?? [];
    return {
      city: granada,
      municipality: municipalities[(index - 1) % municipalities.length],
    };
  }

  const nonGranada = allMunicipalities.filter(({ city }) => city.name !== 'Granada');
  return nonGranada[(index - GRANADA_CLIENTS - 1) % nonGranada.length];
}

async function createClient(
  index: number,
  role: Role,
  city: City,
  municipality: Municipality,
  password: string,
): Promise<User> {
  const firstname = FIRST_NAMES[(index - 1) % FIRST_NAMES.length];
  const lastname = LAST_NAMES[(index - 1) % LAST_NAMES.length];
  const latitude = coordinateNear(11.93, index, municipality.id);
  const longitude = coordinateNear(-85.96, index, city.id);

  return source.getRepository(User).save(
    source.getRepository(User).create({
      firstname,
      lastname,
      email: buildClientDemoEmail(index),
      password,
      phone: `+505 7${String(2000000 + index).slice(1)}`,
      description: `Cliente demo ubicado en ${municipality.name}, ${city.name}.`,
      pictureProfile: `https://api.dicebear.com/8.x/initials/png?seed=${firstname}-${lastname}-${index}`,
      roleId: role.id,
      role,
      cityId: city.id,
      city,
      municipalityId: municipality.id,
      municipality,
      latitude,
      longitude,
      isVerified: index % 5 !== 0,
      verificationStatus:
        index % 5 !== 0 ? VerificationStatus.VERIFIED : VerificationStatus.UNVERIFIED,
      handlesEmergencies: false,
      isBilingual: index % 9 === 0,
      languages: index % 9 === 0 ? ['Español', 'Inglés'] : ['Español'],
    }),
  );
}

async function createAddresses(
  user: User,
  city: City,
  municipality: Municipality,
  index: number,
): Promise<void> {
  const addressRepo = source.getRepository(UserAddress);
  const count = getAddressCountForClient(index);
  const rows = Array.from({ length: count }, (_, addressIndex) => {
    const label = ADDRESS_LABELS[addressIndex % ADDRESS_LABELS.length];
    return addressRepo.create({
      userId: user.id,
      user,
      label,
      reference: `${REFERENCES[(index + addressIndex) % REFERENCES.length]}, ${municipality.name}, ${city.name}`,
      latitude: coordinateNear(Number(user.latitude), index, addressIndex + 1),
      longitude: coordinateNear(Number(user.longitude), index, addressIndex + 2),
      isDefault: addressIndex === 0,
    });
  });

  await addressRepo.save(rows);
}

export async function runPopularClientsSeed(): Promise<void> {
  await source.initialize();

  try {
    const { role, granada, allMunicipalities } = await loadRequiredData();
    const password = await bcrypt.hash(DEFAULT_PASSWORD, 10);

    await clearExistingDemoClients();

    for (let index = 1; index <= TOTAL_CLIENTS; index += 1) {
      const { city, municipality } = pickCityAndMunicipality(
        index,
        granada,
        allMunicipalities,
      );
      const client = await createClient(index, role, city, municipality, password);
      await createAddresses(client, city, municipality, index);

      if (index % 50 === 0) {
        console.log(`Creados ${index}/${TOTAL_CLIENTS} clientes demo...`);
      }
    }

    console.log(`✅ Seeder ${SEED_KEY}: ${TOTAL_CLIENTS} clientes creados.`);
    console.log(
      `Direcciones: 2 a 4 por cliente, con ${GRANADA_CLIENTS} clientes en Granada.`,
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
  void runPopularClientsSeed();
}
