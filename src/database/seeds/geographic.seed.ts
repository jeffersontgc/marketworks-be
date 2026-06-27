import source from '../../../ormconfig';

const SEED_DATA = [
  {
    city: 'Granada',
    municipalities: ['Granada', 'Nandaime', 'Diriomo', 'Diriá'],
  },
  {
    city: 'Managua',
    municipalities: [
      'Managua',
      'Ciudad Sandino',
      'Tipitapa',
      'Ticuantepe',
      'Mateare',
      'San Rafael del Sur',
      'El Crucero',
      'Villa El Carmen',
      'San Francisco Libre',
    ],
  },
  {
    city: 'Masaya',
    municipalities: [
      'Masaya',
      'Nindirí',
      'Masatepe',
      'La Concepción',
      'Niquinohomo',
      'Catarina',
      'Nandasmo',
      'San Juan de Oriente',
      'Tisma',
    ],
  },
  {
    city: 'Carazo',
    municipalities: [
      'Jinotepe',
      'Diriamba',
      'San Marcos',
      'Santa Teresa',
      'Dolores',
      'La Conquista',
      'El Rosario',
      'La Paz de Carazo',
    ],
  },
  {
    city: 'León',
    municipalities: [
      'León',
      'Nagarote',
      'La Paz Centro',
      'Telica',
      'Quezalguaque',
      'Larreynaga',
      'El Sauce',
      'Achuapa',
      'Santa Rosa del Peñón',
      'El Jicaral',
    ],
  },
  {
    city: 'Chinandega',
    municipalities: [
      'Chinandega',
      'El Viejo',
      'Corinto',
      'Chichigalpa',
      'Posoltega',
      'Somotillo',
      'Villa Nueva',
      'Puerto Morazán',
      'San Francisco del Norte',
      'San Pedro del Norte',
      'Cinco Pinos',
      'Santo Tomás del Norte',
      'El Realejo',
    ],
  },
  {
    city: 'Rivas',
    municipalities: [
      'Rivas',
      'San Juan del Sur',
      'Tola',
      'Moyogalpa',
      'Altagracia',
      'San Jorge',
      'Belén',
      'Buenos Aires',
      'Cárdenas',
      'Potosí',
    ],
  },
  {
    city: 'Estelí',
    municipalities: [
      'Estelí',
      'Condega',
      'Pueblo Nuevo',
      'San Juan de Limay',
      'La Trinidad',
      'San Nicolás',
    ],
  },
  {
    city: 'Matagalpa',
    municipalities: [
      'Matagalpa',
      'Sébaco',
      'San Isidro',
      'Ciudad Darío',
      'El Tuma - La Dalia',
      'Muy Muy',
      'Esquipulas',
      'Matiguás',
      'San Ramón',
      'San Dionisio',
      'Terrabona',
      'Rancho Grande',
      'Río Blanco',
    ],
  },
  {
    city: 'Jinotega',
    municipalities: [
      'Jinotega',
      'San Rafael del Norte',
      'Wiwilí de Jinotega',
      'La Concordia',
      'San Sebastián de Yalí',
      'Santa María de Pantasma',
      'El Cuá',
      'San José de Bocay',
    ],
  },
  {
    city: 'Boaco',
    municipalities: [
      'Boaco',
      'Camoapa',
      'San Lorenzo',
      'Teustepe',
      'Santa Lucía',
      'San José de los Remates',
    ],
  },
  {
    city: 'Chontales',
    municipalities: [
      'Juigalpa',
      'Acoyapa',
      'Santo Tomás',
      'Villa Sandino',
      'San Pedro de Lóvago',
      'La Libertad',
      'Santo Domingo',
      'San Francisco de Cuapa',
      'El Coral',
      'Comalapa',
    ],
  },
  {
    city: 'Río San Juan',
    municipalities: [
      'San Carlos',
      'El Castillo',
      'San Miguelito',
      'Morrito',
      'San Juan de Nicaragua',
      'El Almendro',
    ],
  },
  {
    city: 'Madriz',
    municipalities: [
      'Somoto',
      'San Juan de Río Coco',
      'Telpaneca',
      'Yalagüina',
      'Palacagüina',
      'Totogalpa',
      'San Lucas',
      'Las Sabanas',
      'San José de Cusmapa',
    ],
  },
  {
    city: 'Nueva Segovia',
    municipalities: [
      'Ocotal',
      'Jalapa',
      'Wiwilí de Nueva Segovia',
      'El Jícaro',
      'Quilalí',
      'San Fernando',
      'Mozonte',
      'Dipilto',
      'Santa María',
      'Macuelizo',
      'Ciudad Antigua',
    ],
  },
  {
    city: 'RACCN',
    municipalities: [
      'Bilwi',
      'Waspam',
      'Rosita',
      'Bonanza',
      'Siuna',
      'Mulukukú',
      'Prinzapolka',
      'Waslala',
    ],
  },
  {
    city: 'RACCS',
    municipalities: [
      'Bluefields',
      'El Rama',
      'Nueva Guinea',
      'Muelle de los Bueyes',
      'Kukra Hill',
      'Laguna de Perlas',
      'La Cruz de Río Grande',
      'Desembocadura de Río Grande',
      'El Tortuguero',
      'Corn Island',
    ],
  },
];

async function seed() {
  console.log('Inicializando conexión con la base de datos para seeding...');
  await source.initialize();

  const queryRunner = source.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    // Verificar si ya hay datos
    const existingCitiesCount = await queryRunner.query(
      'SELECT COUNT(*) FROM "cities"',
    );
    const count = parseInt(existingCitiesCount[0].count, 10);

    if (count > 0) {
      console.log(
        'Ya existen ciudades y municipios en la base de datos. Saltando seeding.',
      );
      await queryRunner.commitTransaction();
      return;
    }

    console.log('Poblando ciudades y municipios de Nicaragua...');

    for (const entry of SEED_DATA) {
      const cityResult = await queryRunner.query(
        'INSERT INTO "cities" ("name") VALUES ($1) RETURNING "id"',
        [entry.city],
      );
      const cityId = cityResult[0].id;

      for (const mun of entry.municipalities) {
        await queryRunner.query(
          'INSERT INTO "municipalities" ("name", "city_id") VALUES ($1, $2)',
          [mun, cityId],
        );
      }
      console.log(
        `- Insertado: ${entry.city} con ${entry.municipalities.length} municipios`,
      );
    }

    await queryRunner.commitTransaction();
    console.log('Seeding geográfico completado con éxito! 🎉');
  } catch (error) {
    console.error(
      'Error durante el seeding. Revirtiendo transacción...',
      error,
    );
    await queryRunner.rollbackTransaction();
  } finally {
    await queryRunner.release();
    await source.destroy();
  }
}

seed();
