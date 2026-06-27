import source from '../../../ormconfig';

const WORKS_SEED_DATA = [
  // ─── OFICIOS Y MANTENIMIENTO (Originales) ──────────────────────────────────
  {
    name: 'Electricista',
    description: 'Instalación, mantenimiento y reparación de sistemas eléctricos residenciales y comerciales.',
    iconUrl: 'icon-electrician',
  },
  {
    name: 'Plomero / Fontanero',
    description: 'Reparación de fugas, tuberías, instalación de grifos, inodoros y sistemas de agua.',
    iconUrl: 'icon-plumber',
  },
  {
    name: 'Carpintero',
    description: 'Diseño, fabricación, instalación y reparación de muebles y estructuras de madera.',
    iconUrl: 'icon-carpenter',
  },
  {
    name: 'Albañil / Constructor',
    description: 'Construcción y reparación de muros, pisos, cimientos y obras de albañilería en general.',
    iconUrl: 'icon-mason',
  },
  {
    name: 'Pintor',
    description: 'Pintura y preparación de superficies interiores y exteriores en residencias y locales comerciales.',
    iconUrl: 'icon-painter',
  },
  {
    name: 'Soldador',
    description: 'Soldadura y forja de estructuras metálicas, portones, verjas y reparaciones metálicas.',
    iconUrl: 'icon-welder',
  },
  {
    name: 'Cerrajero',
    description: 'Apertura de cerraduras, duplicado de llaves e instalación de sistemas de seguridad físicos.',
    iconUrl: 'icon-locksmith',
  },
  {
    name: 'Técnico de Aire Acondicionado',
    description: 'Instalación, mantenimiento preventivo y reparación de sistemas de refrigeración y climatización.',
    iconUrl: 'icon-hvac',
  },

  // ─── HOGAR Y CUIDADO (Originales) ──────────────────────────────────────────
  {
    name: 'Jardinero',
    description: 'Diseño de jardines, corte de césped, poda de árboles y mantenimiento de áreas verdes.',
    iconUrl: 'icon-gardener',
  },
  {
    name: 'Niñera / Cuidado Infantil',
    description: 'Atención, cuidado y entretenimiento de niños y bebés en el hogar.',
    iconUrl: 'icon-nanny',
  },
  {
    name: 'Cuidador de Adultos Mayores',
    description: 'Asistencia personal, acompañamiento y cuidado diario para personas de la tercera edad.',
    iconUrl: 'icon-elderly-care',
  },
  {
    name: 'Personal de Limpieza Doméstica',
    description: 'Limpieza profunda, orden y tareas generales del hogar.',
    iconUrl: 'icon-cleaning',
  },
  {
    name: 'Paseador de Perros / Cuidado de Mascotas',
    description: 'Paseos diarios, alimentación y cuidado temporal de mascotas a domicilio.',
    iconUrl: 'icon-pet-care',
  },

  // ─── BELLEZA Y CUIDADO PERSONAL (Originales) ───────────────────────────────
  {
    name: 'Barbero',
    description: 'Corte de cabello masculino, afeitado, diseño y cuidado de barba.',
    iconUrl: 'icon-barber',
  },
  {
    name: 'Estilista / Peluquero',
    description: 'Cortes de cabello, tintes, peinados, tratamientos capilares y asesoría de imagen.',
    iconUrl: 'icon-hairdresser',
  },
  {
    name: 'Manicurista / Pedicurista',
    description: 'Cuidado y diseño estético de uñas de manos y pies.',
    iconUrl: 'icon-manicure',
  },
  {
    name: 'Masajista / Terapeuta de SPA',
    description: 'Masajes relajantes, descontracturantes y tratamientos de bienestar corporal.',
    iconUrl: 'icon-massage',
  },
  {
    name: 'Maquillador(a) Profesional',
    description: 'Maquillaje para eventos sociales, novias, sesiones de fotos y maquillaje artístico.',
    iconUrl: 'icon-makeup',
  },

  // ─── SALUD Y BIENESTAR (Originales) ────────────────────────────────────────
  {
    name: 'Médico General',
    description: 'Consulta médica general, diagnósticos, recetas y chequeos de salud preventivos.',
    iconUrl: 'icon-doctor',
  },
  {
    name: 'Fisioterapeuta',
    description: 'Rehabilitación física, ejercicios terapéuticos y tratamiento de lesiones musculares.',
    iconUrl: 'icon-physio',
  },
  {
    name: 'Psicólogo(a)',
    description: 'Terapia psicológica individual, de pareja o familiar para el bienestar mental y emocional.',
    iconUrl: 'icon-psychologist',
  },
  {
    name: 'Nutricionista',
    description: 'Elaboración de planes de alimentación saludables, control de peso y educación nutricional.',
    iconUrl: 'icon-nutritionist',
  },
  {
    name: 'Dentista / Odontólogo',
    description: 'Limpieza dental, calzas, extracciones y tratamientos de salud bucal.',
    iconUrl: 'icon-dentist',
  },
  {
    name: 'Entrenador Personal / Personal Trainer',
    description: 'Diseño de rutinas de ejercicio, asesoría fitness y entrenamiento personalizado a domicilio o gimnasio.',
    iconUrl: 'icon-trainer',
  },

  // ─── TECNOLOGÍA Y SOPORTE (Originales) ─────────────────────────────────────
  {
    name: 'Desarrollador de Software',
    description: 'Creación de sitios web, aplicaciones móviles y sistemas informáticos a medida.',
    iconUrl: 'icon-developer',
  },
  {
    name: 'Técnico de Computadoras y Celulares',
    description: 'Reparación de hardware y software de computadoras, laptops y dispositivos móviles.',
    iconUrl: 'icon-tech-support',
  },
  {
    name: 'Diseñador(a) Gráfico',
    description: 'Creación de logos, branding, piezas publicitarias y diseño digital para redes sociales.',
    iconUrl: 'icon-designer',
  },
  {
    name: 'Especialista en Marketing Digital',
    description: 'Gestión de redes sociales (Community Manager), campañas publicitarias y posicionamiento SEO.',
    iconUrl: 'icon-marketing',
  },

  // ─── EDUCACIÓN Y TUTORÍAS (Originales) ─────────────────────────────────────
  {
    name: 'Profesor de Idiomas',
    description: 'Clases particulares de inglés, español u otros idiomas para todos los niveles.',
    iconUrl: 'icon-teacher',
  },
  {
    name: 'Tutor Académico (Matemáticas/Ciencias)',
    description: 'Refuerzo escolar y tutorías en materias de educación primaria, secundaria y universitaria.',
    iconUrl: 'icon-tutor',
  },
  {
    name: 'Instructor de Música',
    description: 'Clases particulares de canto, piano, guitarra u otros instrumentos musicales.',
    iconUrl: 'icon-music-teacher',
  },

  // ─── SERVICIOS PROFESIONALES (Originales) ──────────────────────────────────
  {
    name: 'Contador Público',
    description: 'Declaración de impuestos, contabilidad general y asesoría financiera para pymes y profesionales.',
    iconUrl: 'icon-accountant',
  },
  {
    name: 'Abogado / Consultor Legal',
    description: 'Asesoría jurídica, redacción de contratos, escrituras y representación legal.',
    iconUrl: 'icon-lawyer',
  },
  {
    name: 'Traductor / Intérprete',
    description: 'Traducción de documentos oficiales o interpretación en tiempo real entre idiomas.',
    iconUrl: 'icon-translator',
  },

  // ─── GASTRONOMÍA Y EVENTOS (Originales) ────────────────────────────────────
  {
    name: 'Cocinero / Chef a Domicilio',
    description: 'Preparación de menús especiales para eventos privados o comidas familiares en el hogar.',
    iconUrl: 'icon-chef',
  },
  {
    name: 'Pastelero / Repostero',
    description: 'Elaboración de pasteles personalizados, postres y bocadillos para celebraciones.',
    iconUrl: 'icon-baker',
  },
  {
    name: 'Fotógrafo / Videógrafo',
    description: 'Sesiones de fotos de retratos, productos, eventos sociales y edición de video profesional.',
    iconUrl: 'icon-camera',
  },

  // ─── TRANSPORTE Y MUDANZAS (Originales) ────────────────────────────────────
  {
    name: 'Servicio de Mudanzas y Acarreos',
    description: 'Carga, transporte seguro y descarga de muebles y pertenencias residenciales o de oficinas.',
    iconUrl: 'icon-moving',
  },
  {
    name: 'Mecánico Automotriz a Domicilio',
    description: 'Diagnóstico rápido, cambio de aceite, frenos y reparaciones mecánicas generales de vehículos.',
    iconUrl: 'icon-mechanic',
  },
  {
    name: 'Taxista',
    description: 'Servicios de transporte de pasajeros, traslados urbanos e interurbanos seguros.',
    iconUrl: 'icon-taxi',
  },

  // ─── NUEVAS ADICIONES Y ESPECIALIZACIONES (Agregadas sin eliminar las anteriores) ───
  {
    name: 'Abogado Penalista',
    description: 'Defensa y representación legal en casos de delitos, juicios penales y asesoramiento legal criminal.',
    iconUrl: 'icon-law-criminal',
  },
  {
    name: 'Abogado de Familia',
    description: 'Especialista en divorcios, pensiones alimenticias, custodias, adopciones y asuntos familiares.',
    iconUrl: 'icon-law-family',
  },
  {
    name: 'Abogado Laboral',
    description: 'Resolución de conflictos de trabajo, despidos injustificados, contratos y defensa del trabajador.',
    iconUrl: 'icon-law-labor',
  },
  {
    name: 'Abogado Civil y Comercial',
    description: 'Redacción de contratos, demandas civiles, recuperación de cartera, disputas de propiedad.',
    iconUrl: 'icon-law-civil',
  },
  {
    name: 'Abogado Notario Público',
    description: 'Cartas de poder, autenticaciones de firmas, escrituras públicas, matrimonios y compraventas.',
    iconUrl: 'icon-law-notary',
  },
  {
    name: 'Contador General',
    description: 'Gestión de libros contables, balances financieros, nóminas y administración de cuentas.',
    iconUrl: 'icon-finance-general',
  },
  {
    name: 'Contador Tributario',
    description: 'Declaración de impuestos fiscales (DGI, Alcaldía), planificación fiscal y auditorías tributarias.',
    iconUrl: 'icon-finance-tax',
  },
  {
    name: 'Auditor Financiero',
    description: 'Examen de estados financieros para verificar exactitud, cumplimiento normativo y control interno.',
    iconUrl: 'icon-finance-audit',
  },
  {
    name: 'Asesor Financiero y de Negocios',
    description: 'Planificación de inversiones, viabilidad de proyectos, reducción de costos y estructuración.',
    iconUrl: 'icon-finance-advisor',
  },
  {
    name: 'Dentista / Odontólogo General',
    description: 'Salud bucal general, limpiezas dentales, calzas, extracciones simples y diagnósticos.',
    iconUrl: 'icon-health-dental',
  },
  {
    name: 'Ortodoncista',
    description: 'Diseño e instalación de brackets (frenillos), alineación de dientes y corrección de mordida.',
    iconUrl: 'icon-health-orthodontics',
  },
  {
    name: 'Endodoncista',
    description: 'Especialista en tratamiento de canales radiculares para salvar piezas dentales dañadas.',
    iconUrl: 'icon-health-endodontics',
  },
  {
    name: 'Podólogo',
    description: 'Tratamiento y cuidado especializado de los pies (uñeros, callosidades, pie diabético, hongos).',
    iconUrl: 'icon-health-podiatry',
  },
  {
    name: 'Fisioterapeuta / Kinesiólogo',
    description: 'Rehabilitación física de lesiones, dolores musculares, masajes terapéuticos y recuperación.',
    iconUrl: 'icon-health-physio',
  },
  {
    name: 'Optometrista',
    description: 'Exámenes de la vista, diagnóstico de problemas refractivos y adaptación de lentes recetados.',
    iconUrl: 'icon-health-optometry',
  },
  {
    name: 'Dermatólogo',
    description: 'Cuidado y tratamiento de afecciones de la piel, cabello, uñas y prevención del cáncer de piel.',
    iconUrl: 'icon-health-dermatology',
  },
  {
    name: 'Pediatra',
    description: 'Cuidado médico preventivo y tratamiento de enfermedades específicas en niños y adolescentes.',
    iconUrl: 'icon-health-pediatrician',
  },
  {
    name: 'Psicólogo Clínico',
    description: 'Atención psicológica, psicoterapia individual, de pareja o infantil para la salud mental.',
    iconUrl: 'icon-health-psychology',
  },
  {
    name: 'Nutricionista Clínico',
    description: 'Asesoramiento nutricional, dietas para condiciones médicas, control de peso e instrucción.',
    iconUrl: 'icon-health-nutritionist',
  },
  {
    name: 'Terapeuta del Lenguaje',
    description: 'Diagnóstico y tratamiento de problemas de habla, pronunciación y comunicación.',
    iconUrl: 'icon-health-speech',
  },
  {
    name: 'Peluquero / Estilista Canino',
    description: 'Baño, corte de pelo, limpieza de oídos y uñas para perros y gatos.',
    iconUrl: 'icon-care-pet-groomer',
  },
  {
    name: 'Especialista en Pestañas y Cejas',
    description: 'Extensiones de pestañas una a una, laminado de cejas, microblading y diseño de mirada.',
    iconUrl: 'icon-beauty-eyebrows',
  },
  {
    name: 'Técnico de Electrodomésticos',
    description: 'Reparación de lavadoras, refrigeradoras, microondas, cocinas y electrodomésticos.',
    iconUrl: 'icon-build-appliances',
  },
  {
    name: 'Fumigador / Control de Plagas',
    description: 'Eliminación de insectos, roedores y plagas en viviendas, jardines y locales comerciales.',
    iconUrl: 'icon-build-pest-control',
  },
  {
    name: 'Chofer Privado',
    description: 'Conductor por días, viajes interdepartamentales o traslados ejecutivos seguros.',
    iconUrl: 'icon-transport-driver',
  },
  {
    name: 'Animador de Eventos / DJ',
    description: 'Audio, luces, animación de fiestas infantiles, bodas, maestro de ceremonia y DJ en vivo.',
    iconUrl: 'icon-event-dj',
  },
  {
    name: 'Entrenador Gym',
    description: 'Instrucción de ejercicios físicos, rutinas de gimnasio, musculación y acondicionamiento deportivo.',
    iconUrl: 'icon-gym-trainer',
  },
];

async function seed() {
  console.log('Inicializando conexión con la base de datos para seeding de trabajos (preservando anteriores)...');
  await source.initialize();

  const queryRunner = source.createQueryRunner();
  await queryRunner.connect();
  await queryRunner.startTransaction();

  try {
    // Verificar si ya hay datos
    const existingWorksCount = await queryRunner.query('SELECT COUNT(*) FROM "works"');
    const count = parseInt(existingWorksCount[0].count, 10);

    if (count > 0) {
      console.log('Ya existen trabajos en la base de datos. Saltando seeding.');
      await queryRunner.commitTransaction();
      return;
    }

    console.log('Poblando catálogo completo de trabajos y profesiones...');

    for (const work of WORKS_SEED_DATA) {
      await queryRunner.query(
        'INSERT INTO "works" ("name", "description", "icon_url") VALUES ($1, $2, $3)',
        [work.name, work.description, work.iconUrl]
      );
    }

    await queryRunner.commitTransaction();
    console.log(`Seeding de trabajos completado! 🎉 Se insertaron ${WORKS_SEED_DATA.length} profesiones y oficios.`);
  } catch (error) {
    console.error('Error durante el seeding de trabajos. Revirtiendo transacción...', error);
    await queryRunner.rollbackTransaction();
  } finally {
    await queryRunner.release();
    await source.destroy();
  }
}

seed();
