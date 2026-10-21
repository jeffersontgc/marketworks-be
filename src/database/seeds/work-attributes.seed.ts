import source from '../../../ormconfig';
import { v4 as uuidv4 } from 'uuid';
import { Work } from '../../works/entities/work.entity';
import { WorkAttribute } from '../../works/entities/work-attribute.entity';
import { WorkAttributeOption } from '../../works/entities/work-attribute-option.entity';
import { WorkAttributeType } from '../../utils/enums';

/**
 * Seed de ATRIBUTOS por oficio (formulario dinámico de creación de servicio +
 * filtros facetados del cliente). Idempotente: reescribe los atributos de cada
 * oficio en cada corrida.
 *
 *   yarn db:seed:work-attributes
 *
 * Aplica un set COMÚN a todos los oficios + atributos ESPECÍFICOS por oficio.
 * Se va completando por lotes; los oficios sin específicos definidos reciben
 * igualmente los comunes.
 */

// ── DSL compacto ────────────────────────────────────────────────────────────
type OptIn = string | [string, string];
interface AttrDef {
  key: string;
  label: string;
  type: WorkAttributeType;
  options?: OptIn[];
  helpText?: string;
  unit?: string;
  filterable?: boolean;
  dependsOnKey?: string;
  dependsOnValue?: string;
}

const singleSelectAttribute = (
  key: string,
  label: string,
  options: OptIn[],
  overrides: Partial<AttrDef> = {},
): AttrDef => ({
  key,
  label,
  type: WorkAttributeType.SINGLE_SELECT,
  options,
  ...overrides,
});

const multiSelectAttribute = (
  key: string,
  label: string,
  options: OptIn[],
  overrides: Partial<AttrDef> = {},
): AttrDef => ({
  key,
  label,
  type: WorkAttributeType.MULTI_SELECT,
  options,
  ...overrides,
});

const booleanAttribute = (
  key: string,
  label: string,
  overrides: Partial<AttrDef> = {},
): AttrDef => ({
  key,
  label,
  type: WorkAttributeType.BOOLEAN,
  ...overrides,
});

const numericAttribute = (
  key: string,
  label: string,
  unit: string,
  overrides: Partial<AttrDef> = {},
): AttrDef => ({
  key,
  label,
  type: WorkAttributeType.NUMBER,
  unit,
  ...overrides,
});

// ── Atributos comunes (a casi todos los oficios) ────────────────────────────
const COMMON: AttrDef[] = [
  numericAttribute('experiencia_anios', 'Años de experiencia', 'años', {
    filterable: true,
  }),
  booleanAttribute('a_domicilio', '¿Atiende a domicilio?'),
  booleanAttribute('emergencias', '¿Atiende emergencias?'),
  booleanAttribute('garantia', '¿Ofrece garantía del trabajo?'),
  multiSelectAttribute('formas_pago', 'Formas de pago', [
    'Efectivo',
    'Transferencia',
    'Tarjeta',
  ]),
];

// Opciones reutilizables
const MARCAS_VEHICULO: OptIn[] = [
  'Toyota',
  'Honda',
  'Nissan',
  'Hyundai',
  'Kia',
  'Mazda',
  'Mitsubishi',
  'Suzuki',
  'Ford',
  'Chevrolet',
  'Volkswagen',
  'Otras',
];

// ── Atributos ESPECÍFICOS por oficio (clave = nombre exacto del Work) ────────
const DEFS: Record<string, AttrDef[]> = {
  // ─── HOGAR Y REPARACIONES ──────────────────────────────────────────────────
  Electricista: [
    multiSelectAttribute('tipo_instalacion', 'Tipo de instalación', [
      'Residencial',
      'Comercial',
      'Industrial',
    ]),
    multiSelectAttribute('trabajos', '¿Qué trabajos realiza?', [
      'Instalaciones nuevas',
      'Reparaciones',
      'Cableado',
      'Paneles y breakers',
      'Iluminación',
      'Cámaras y redes',
    ]),
    booleanAttribute('certificado', '¿Es electricista certificado?'),
  ],
  'Plomero / Fontanero': [
    multiSelectAttribute('trabajos', '¿Qué trabajos realiza?', [
      'Fugas',
      'Tuberías',
      'Inodoros y grifos',
      'Calentadores',
      'Destape de drenajes',
      'Cisternas y bombas',
    ]),
    multiSelectAttribute('tipo', 'Tipo de servicio', [
      'Residencial',
      'Comercial',
    ]),
  ],
  Carpintero: [
    multiSelectAttribute('trabajos', '¿Qué trabajos realiza?', [
      'Muebles a medida',
      'Closets y cocinas',
      'Puertas',
      'Reparaciones',
      'Estructuras de madera',
    ]),
    multiSelectAttribute('material', 'Materiales que trabaja', [
      'Madera sólida',
      'MDF / melamina',
      'Plywood',
    ]),
  ],
  'Albañil / Constructor': [
    multiSelectAttribute('trabajos', '¿Qué trabajos realiza?', [
      'Muros',
      'Pisos y cerámica',
      'Cimientos',
      'Repellos',
      'Remodelaciones',
      'Techos',
    ]),
    singleSelectAttribute('escala', 'Escala de obra', [
      'Pequeña',
      'Mediana',
      'Grande',
    ]),
  ],
  Pintor: [
    multiSelectAttribute('superficie', 'Superficies', [
      'Interiores',
      'Exteriores',
      'Madera',
      'Metal',
    ]),
    multiSelectAttribute('trabajos', '¿Qué incluye el trabajo?', [
      'Pintura',
      'Empaste y preparación',
      'Texturizado',
      'Impermeabilizado',
    ]),
  ],
  Soldador: [
    multiSelectAttribute('tipo_soldadura', 'Tipo de soldadura', [
      'Arco',
      'MIG',
      'TIG',
    ]),
    multiSelectAttribute('trabajos', '¿Qué fabrica o repara?', [
      'Portones y verjas',
      'Estructuras metálicas',
      'Rejas',
      'Reparaciones',
    ]),
  ],
  Cerrajero: [
    multiSelectAttribute('trabajos', '¿Qué servicios ofrece?', [
      'Apertura de cerraduras',
      'Duplicado de llaves',
      'Cambio de cerraduras',
      'Cerraduras de seguridad',
    ]),
    booleanAttribute('atiende_autos', '¿Atiende cerrajería de autos?'),
  ],
  'Técnico de Aire Acondicionado': [
    multiSelectAttribute('trabajos', '¿Qué servicios ofrece?', [
      'Instalación',
      'Mantenimiento',
      'Recarga de gas',
      'Reparación',
    ]),
    multiSelectAttribute('tipo_equipo', 'Tipo de equipo', [
      'Split',
      'Ventana',
      'Central',
      'Inverter',
    ]),
  ],
  Jardinero: [
    multiSelectAttribute('trabajos', '¿Qué servicios ofrece?', [
      'Poda',
      'Corte de césped',
      'Diseño y paisajismo',
      'Sistemas de riego',
      'Fumigación de jardín',
    ]),
  ],
  'Técnico de Electrodomésticos': [
    multiSelectAttribute('equipos', '¿Qué equipos repara?', [
      'Refrigeradora',
      'Lavadora',
      'Cocina',
      'Microondas',
      'Secadora',
      'Televisor',
    ]),
    multiSelectAttribute('trabajos', 'Servicios', [
      'Reparación',
      'Mantenimiento',
      'Instalación',
    ]),
  ],
  'Fumigador / Control de Plagas': [
    multiSelectAttribute('plagas', '¿Qué plagas controla?', [
      'Cucarachas',
      'Roedores',
      'Termitas / comején',
      'Zancudos',
      'Hormigas',
      'Chinches',
    ]),
    singleSelectAttribute('tipo_lugar', 'Tipo de lugar', [
      'Residencial',
      'Comercial',
      'Ambos',
    ]),
    booleanAttribute(
      'productos_organicos',
      '¿Usa productos orgánicos / pet-friendly?',
    ),
  ],

  // ─── TRANSPORTE Y AUTOMOTRIZ ────────────────────────────────────────────────
  'Mecánico Automotriz a Domicilio': [
    multiSelectAttribute('vehiculos', '¿Qué vehículos atiende?', [
      'Moto',
      'Carro',
      'Camión',
    ]),
    singleSelectAttribute(
      'cilindrada',
      'Cilindrada de motos',
      ['Baja cilindrada', 'Alta cilindrada', 'Ambas'],
      { dependsOnKey: 'vehiculos', dependsOnValue: 'Moto' },
    ),
    multiSelectAttribute('trabajos', '¿Qué trabajos realiza?', [
      'Mantenimiento general',
      'Frenos',
      'Motor',
      'Sistema eléctrico',
      'Suspensión',
      'Diagnóstico / scanner',
    ]),
    multiSelectAttribute(
      'marcas',
      'Marcas en las que se especializa',
      MARCAS_VEHICULO,
    ),
    multiSelectAttribute('transmision', 'Transmisión', [
      'Mecánica',
      'Automática',
    ]),
  ],
  'Servicio de Mudanzas y Acarreos': [
    multiSelectAttribute('tipo', 'Tipo de mudanza', [
      'Residencial',
      'Oficina',
      'Carga pesada',
    ]),
    multiSelectAttribute('incluye', '¿Qué incluye?', [
      'Embalaje',
      'Carga y descarga',
      'Transporte',
      'Desarme y armado de muebles',
    ]),
    multiSelectAttribute('vehiculo', 'Vehículo', [
      'Camión',
      'Camioneta',
      'Furgón',
    ]),
  ],
  Taxista: [
    multiSelectAttribute('tipo_servicio', 'Tipo de servicio', [
      'Local',
      'Aeropuerto',
      'Interdepartamental',
      'Encomiendas',
    ]),
    numericAttribute(
      'capacidad_pasajeros',
      'Capacidad de pasajeros',
      'pasajeros',
    ),
    booleanAttribute(
      'aire_acondicionado',
      '¿El vehículo tiene aire acondicionado?',
    ),
  ],
  'Chofer Privado': [
    multiSelectAttribute('tipo', 'Tipo de servicio', [
      'Personal',
      'Ejecutivo',
      'Eventos',
      'Turismo',
    ]),
    booleanAttribute('vehiculo_propio', '¿Vehículo propio?'),
  ],

  // ─── CUIDADO (PERSONAS Y MASCOTAS) ──────────────────────────────────────────
  'Niñera / Cuidado Infantil': [
    multiSelectAttribute('edades', '¿Qué edades cuida?', [
      'Bebés (0-2)',
      'Preescolar (3-5)',
      'Escolar (6-12)',
    ]),
    multiSelectAttribute('servicios', 'Servicios', [
      'Cuidado diurno',
      'Cuidado nocturno',
      'Apoyo con tareas',
      'Cocina para niños',
    ]),
    booleanAttribute('primeros_auxilios', '¿Tiene curso de primeros auxilios?'),
  ],
  'Cuidador de Adultos Mayores': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Compañía',
      'Higiene y movilidad',
      'Administración de medicamentos',
      'Cocina',
      'Cuidado nocturno',
    ]),
    booleanAttribute(
      'formacion_salud',
      '¿Tiene formación en salud / enfermería?',
    ),
  ],
  'Personal de Limpieza Doméstica': [
    multiSelectAttribute('tipo', 'Tipo de limpieza', [
      'Casas',
      'Apartamentos',
      'Oficinas',
      'Limpieza profunda',
      'Post-construcción',
    ]),
    multiSelectAttribute('frecuencia', 'Frecuencia', [
      'Una vez',
      'Semanal',
      'Quincenal',
      'Mensual',
    ]),
    booleanAttribute('insumos_propios', '¿Lleva sus propios productos?'),
  ],
  'Paseador de Perros / Cuidado de Mascotas': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Paseos',
      'Guardería',
      'Hospedaje',
      'Visitas a domicilio',
    ]),
    multiSelectAttribute('mascotas', 'Mascotas', ['Perros', 'Gatos', 'Otros']),
    multiSelectAttribute('tamano', 'Tamaños que maneja', [
      'Pequeños',
      'Medianos',
      'Grandes',
    ]),
  ],

  // ─── BELLEZA Y CUIDADO PERSONAL ─────────────────────────────────────────────
  Barbero: [
    multiSelectAttribute('servicios', 'Servicios', [
      'Corte',
      'Barba',
      'Diseños / freestyle',
      'Tinte',
      'Mascarillas',
      'Cejas',
    ]),
    booleanAttribute('hace_disenos', '¿Hace diseños?'),
    multiSelectAttribute('atiende', 'Atiende a', ['Adultos', 'Niños']),
  ],
  'Estilista / Peluquero': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Corte',
      'Tinte',
      'Mechas / balayage',
      'Peinados',
      'Tratamientos',
      'Alisados',
      'Recogidos de evento',
    ]),
    multiSelectAttribute('genero', 'Atiende', ['Mujer', 'Hombre', 'Unisex']),
  ],
  'Manicurista / Pedicurista': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Manicure',
      'Pedicure',
      'Uñas acrílicas',
      'Gel / semipermanente',
      'Nail art',
      'Spa de manos y pies',
    ]),
  ],
  'Masajista / Terapeuta de SPA': [
    multiSelectAttribute('tipos', 'Tipos de masaje', [
      'Relajante',
      'Descontracturante',
      'Deportivo',
      'Piedras calientes',
      'Reflexología',
      'Drenaje linfático',
    ]),
    multiSelectAttribute('lugar', 'Lugar de atención', [
      'En spa',
      'A domicilio',
    ]),
  ],
  'Maquillador(a) Profesional': [
    multiSelectAttribute('eventos', 'Especialidad', [
      'Novias',
      'Social / fiesta',
      'Editorial',
      'Caracterización',
      'Quinceañeras',
    ]),
    booleanAttribute('incluye_peinado', '¿Incluye peinado?'),
  ],
  'Peluquero / Estilista Canino': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Baño',
      'Corte',
      'Deslanado',
      'Corte de uñas',
      'Limpieza dental',
    ]),
    multiSelectAttribute('tamano', 'Tamaño de mascotas', [
      'Pequeños',
      'Medianos',
      'Grandes',
    ]),
  ],
  'Especialista en Pestañas y Cejas': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Extensiones de pestañas',
      'Lifting de pestañas',
      'Laminado de cejas',
      'Diseño de cejas',
      'Henna',
      'Microblading',
    ]),
  ],

  // ─── SALUD Y BIENESTAR ──────────────────────────────────────────────────────
  'Médico General': [
    multiSelectAttribute('modalidad', 'Modalidad', [
      'Presencial',
      'A domicilio',
      'Teleconsulta',
    ]),
    multiSelectAttribute('atiende', 'Atiende a', [
      'Niños',
      'Adultos',
      'Adultos mayores',
    ]),
    booleanAttribute('acepta_seguro', '¿Acepta seguro médico?'),
  ],
  Fisioterapeuta: [
    multiSelectAttribute('areas', 'Áreas', [
      'Deportiva',
      'Ortopédica',
      'Neurológica',
      'Post-operatoria',
      'Geriátrica',
    ]),
    multiSelectAttribute('lugar', 'Lugar de atención', [
      'En consultorio',
      'A domicilio',
    ]),
  ],
  'Psicólogo(a)': [
    multiSelectAttribute('enfoque', 'Enfoque', [
      'Cognitivo-conductual',
      'Psicoanálisis',
      'Humanista',
      'Sistémico / familiar',
    ]),
    multiSelectAttribute('poblacion', 'Población', [
      'Niños',
      'Adolescentes',
      'Adultos',
      'Parejas',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  Nutricionista: [
    multiSelectAttribute('areas', 'Áreas', [
      'Pérdida de peso',
      'Deportiva',
      'Clínica',
      'Vegetariana / vegana',
      'Infantil',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Dentista / Odontólogo': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Limpieza',
      'Resinas',
      'Extracciones',
      'Endodoncia',
      'Ortodoncia',
      'Blanqueamiento',
      'Prótesis',
    ]),
    booleanAttribute('acepta_seguro', '¿Acepta seguro?'),
  ],
  'Entrenador Personal / Personal Trainer': [
    multiSelectAttribute('objetivos', 'Objetivos', [
      'Pérdida de peso',
      'Hipertrofia',
      'Tonificación',
      'Fuerza',
      'Resistencia',
    ]),
    multiSelectAttribute('lugar', 'Lugar', [
      'Gimnasio',
      'A domicilio',
      'En línea',
    ]),
    multiSelectAttribute('especialidad', 'Especialidad', [
      'Funcional',
      'Pesas',
      'HIIT',
      'Yoga',
      'Crossfit',
    ]),
  ],
  'Dentista / Odontólogo General': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Limpieza',
      'Resinas',
      'Extracciones',
      'Blanqueamiento',
      'Prótesis',
      'Urgencias',
    ]),
    booleanAttribute('acepta_seguro', '¿Acepta seguro?'),
  ],
  Ortodoncista: [
    multiSelectAttribute('aparatos', 'Tratamientos', [
      'Brackets metálicos',
      'Brackets estéticos',
      'Ortodoncia invisible / alineadores',
      'Aparatos removibles',
    ]),
    multiSelectAttribute('atiende', 'Atiende a', ['Niños', 'Adultos']),
  ],
  Endodoncista: [
    multiSelectAttribute('servicios', 'Servicios', [
      'Tratamiento de conducto',
      'Retratamiento',
      'Microscopía',
      'Urgencias de dolor',
    ]),
    booleanAttribute('acepta_seguro', '¿Acepta seguro?'),
  ],
  Podólogo: [
    multiSelectAttribute('servicios', 'Servicios', [
      'Uñas encarnadas',
      'Pie diabético',
      'Callos y durezas',
      'Plantillas ortopédicas',
      'Hongos',
    ]),
  ],
  'Fisioterapeuta / Kinesiólogo': [
    multiSelectAttribute('areas', 'Áreas', [
      'Deportiva',
      'Ortopédica',
      'Neurológica',
      'Respiratoria',
      'Post-operatoria',
    ]),
    multiSelectAttribute('lugar', 'Lugar de atención', [
      'En consultorio',
      'A domicilio',
    ]),
  ],
  Optometrista: [
    multiSelectAttribute('servicios', 'Servicios', [
      'Examen de la vista',
      'Lentes de contacto',
      'Armazones',
      'Terapia visual',
    ]),
  ],
  Dermatólogo: [
    multiSelectAttribute('areas', 'Áreas', [
      'Clínica',
      'Estética',
      'Acné',
      'Cirugía menor',
      'Pediátrica',
    ]),
    booleanAttribute('acepta_seguro', '¿Acepta seguro?'),
  ],
  Pediatra: [
    multiSelectAttribute('servicios', 'Servicios', [
      'Control de niño sano',
      'Vacunas',
      'Enfermedades comunes',
      'Recién nacidos',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', [
      'Presencial',
      'A domicilio',
      'Teleconsulta',
    ]),
    booleanAttribute('acepta_seguro', '¿Acepta seguro?'),
  ],
  'Psicólogo Clínico': [
    multiSelectAttribute('enfoque', 'Enfoque', [
      'Cognitivo-conductual',
      'Psicoanálisis',
      'Humanista',
      'Sistémico',
    ]),
    multiSelectAttribute('atiende', 'Atiende', [
      'Ansiedad',
      'Depresión',
      'Trauma',
      'Parejas',
      'Adicciones',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Nutricionista Clínico': [
    multiSelectAttribute('areas', 'Áreas', [
      'Diabetes',
      'Enfermedad renal',
      'Obesidad',
      'Trastornos digestivos',
      'Oncología',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Terapeuta del Lenguaje': [
    multiSelectAttribute('areas', 'Áreas', [
      'Lenguaje infantil',
      'Habla / articulación',
      'Voz',
      'Post-ACV',
      'Deglución',
    ]),
    multiSelectAttribute('poblacion', 'Población', ['Niños', 'Adultos']),
  ],
  'Entrenador Gym': [
    multiSelectAttribute('especialidad', 'Especialidad', [
      'Pesas',
      'Funcional',
      'Crossfit',
      'Cardio',
      'HIIT',
    ]),
    multiSelectAttribute('objetivos', 'Objetivos', [
      'Pérdida de peso',
      'Hipertrofia',
      'Fuerza',
      'Resistencia',
    ]),
  ],

  // ─── TECNOLOGÍA ─────────────────────────────────────────────────────────────
  'Desarrollador de Software': [
    multiSelectAttribute('areas', 'Áreas', [
      'Web',
      'Móvil',
      'Backend / API',
      'E-commerce',
      'Software a medida',
      'Mantenimiento',
    ]),
    multiSelectAttribute('tecnologias', 'Tecnologías', [
      'JavaScript / TypeScript',
      'React',
      'Node',
      'Python',
      'PHP / Laravel',
      '.NET',
      'WordPress',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Remoto', 'Presencial']),
  ],
  'Técnico de Computadoras y Celulares': [
    multiSelectAttribute('equipos', 'Equipos', [
      'Laptops',
      'PC de escritorio',
      'Celulares',
      'Tablets',
      'Impresoras',
    ]),
    multiSelectAttribute('servicios', 'Servicios', [
      'Reparación de hardware',
      'Software / formateo',
      'Cambio de pantalla',
      'Recuperación de datos',
      'Limpieza y mantenimiento',
    ]),
  ],
  'Diseñador(a) Gráfico': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Logos y branding',
      'Redes sociales',
      'Flyers y afiches',
      'Editorial',
      'Empaques',
      'Ilustración',
    ]),
    multiSelectAttribute('software', 'Herramientas', [
      'Photoshop',
      'Illustrator',
      'InDesign',
      'Figma',
      'Canva',
    ]),
  ],
  'Especialista en Marketing Digital': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Manejo de redes',
      'Pauta / ads',
      'SEO',
      'Email marketing',
      'Creación de contenido',
      'Estrategia',
    ]),
    multiSelectAttribute('plataformas', 'Plataformas', [
      'Facebook / Instagram',
      'Google',
      'TikTok',
      'LinkedIn',
    ]),
  ],

  // ─── EDUCACIÓN ──────────────────────────────────────────────────────────────
  'Profesor de Idiomas': [
    multiSelectAttribute('idiomas', 'Idiomas', [
      'Inglés',
      'Español',
      'Francés',
      'Portugués',
      'Italiano',
      'Alemán',
    ]),
    multiSelectAttribute('nivel', 'Niveles', [
      'Básico',
      'Intermedio',
      'Avanzado',
      'Conversacional',
      'Preparación de exámenes',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
    multiSelectAttribute('formato', 'Formato', ['Individual', 'Grupal']),
  ],
  'Tutor Académico (Matemáticas/Ciencias)': [
    multiSelectAttribute('materias', 'Materias', [
      'Matemáticas',
      'Física',
      'Química',
      'Biología',
      'Estadística',
    ]),
    multiSelectAttribute('nivel', 'Nivel', [
      'Primaria',
      'Secundaria',
      'Universitario',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Instructor de Música': [
    multiSelectAttribute('instrumentos', 'Instrumentos', [
      'Guitarra',
      'Piano / teclado',
      'Canto',
      'Batería',
      'Bajo',
      'Violín',
    ]),
    multiSelectAttribute('nivel', 'Nivel', [
      'Principiante',
      'Intermedio',
      'Avanzado',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],

  // ─── LEGAL Y FINANZAS ───────────────────────────────────────────────────────
  'Contador Público': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Contabilidad mensual',
      'Declaraciones de impuestos',
      'Nómina / planilla',
      'Estados financieros',
      'Constitución de empresas',
    ]),
    multiSelectAttribute('clientes', 'Clientes', [
      'Personas',
      'PYMES',
      'Empresas',
    ]),
  ],
  'Abogado / Consultor Legal': [
    multiSelectAttribute('areas', 'Áreas de práctica', [
      'Civil',
      'Penal',
      'Familia',
      'Laboral',
      'Mercantil',
      'Notarial',
      'Migratorio',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
    booleanAttribute('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Traductor / Intérprete': [
    multiSelectAttribute('idiomas', 'Combinaciones de idioma', [
      'Inglés-Español',
      'Español-Inglés',
      'Francés',
      'Portugués',
      'Italiano',
      'Alemán',
    ]),
    multiSelectAttribute('tipo', 'Tipo', [
      'Documentos',
      'Traducción jurada / legal',
      'Interpretación simultánea',
      'Subtítulos',
    ]),
    booleanAttribute('certificado', '¿Traductor certificado?'),
  ],
  'Abogado Penalista': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Defensa penal',
      'Delitos económicos',
      'Violencia intrafamiliar',
      'Excarcelaciones',
      'Recursos y apelaciones',
    ]),
    booleanAttribute('disponibilidad_24h', '¿Disponibilidad 24/7?'),
    booleanAttribute('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Abogado de Familia': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Divorcios',
      'Pensión alimenticia',
      'Custodia',
      'Adopciones',
      'Sucesiones',
    ]),
    multiSelectAttribute('modalidad', 'Modalidad', ['Presencial', 'En línea']),
    booleanAttribute('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Abogado Laboral': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Liquidaciones',
      'Despidos',
      'Demandas laborales',
      'Asesoría a empresas',
      'Riesgos laborales',
    ]),
    multiSelectAttribute('representa', 'Representa a', [
      'Trabajadores',
      'Empresas',
    ]),
    booleanAttribute('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Abogado Civil y Comercial': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Contratos',
      'Cobros judiciales',
      'Propiedades / inmuebles',
      'Sociedades',
      'Daños y perjuicios',
    ]),
    multiSelectAttribute('clientes', 'Clientes', ['Personas', 'Empresas']),
  ],
  'Abogado Notario Público': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Escrituras',
      'Poderes',
      'Compraventas',
      'Constitución de sociedades',
      'Autenticaciones',
      'Testamentos',
    ]),
  ],
  'Contador General': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Registros contables',
      'Estados financieros',
      'Conciliaciones',
      'Nómina',
      'Cuentas por pagar / cobrar',
    ]),
    multiSelectAttribute('clientes', 'Clientes', [
      'PYMES',
      'Empresas',
      'Personas',
    ]),
  ],
  'Contador Tributario': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Declaraciones DGI',
      'Planificación fiscal',
      'IVA / IR',
      'Defensa ante fiscalizaciones',
      'Cierre fiscal',
    ]),
    multiSelectAttribute('clientes', 'Clientes', [
      'Personas',
      'PYMES',
      'Empresas',
    ]),
  ],
  'Auditor Financiero': [
    multiSelectAttribute('tipo', 'Tipo de auditoría', [
      'Financiera',
      'Interna',
      'Forense',
      'Tributaria',
      'Control interno',
    ]),
    multiSelectAttribute('sector', 'Sector', ['Privado', 'ONG', 'Público']),
  ],
  'Asesor Financiero y de Negocios': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Planes de negocio',
      'Inversiones',
      'Finanzas personales',
      'Reestructuración',
      'Búsqueda de financiamiento',
    ]),
    multiSelectAttribute('clientes', 'Clientes', [
      'Personas',
      'Emprendedores',
      'Empresas',
    ]),
  ],

  // ─── EVENTOS Y GASTRONOMÍA ──────────────────────────────────────────────────
  'Cocinero / Chef a Domicilio': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Cenas privadas',
      'Eventos',
      'Meal prep semanal',
      'Clases de cocina',
      'Catering',
    ]),
    multiSelectAttribute('cocina', 'Tipo de cocina', [
      'Nacional',
      'Internacional',
      'Italiana',
      'Asiática',
      'Parrilla',
      'Repostería',
      'Vegetariana',
    ]),
    numericAttribute('comensales_max', 'Comensales máximos', 'personas'),
  ],
  'Pastelero / Repostero': [
    multiSelectAttribute('productos', 'Productos', [
      'Pasteles',
      'Cupcakes',
      'Postres',
      'Mesa de dulces',
      'Galletas decoradas',
      'Panadería',
    ]),
    multiSelectAttribute('ocasiones', 'Ocasiones', [
      'Cumpleaños',
      'Bodas',
      'Baby shower',
      'Corporativo',
    ]),
    multiSelectAttribute('opciones_especiales', 'Opciones especiales', [
      'Sin azúcar',
      'Sin gluten',
      'Veganos',
    ]),
  ],
  'Fotógrafo / Videógrafo': [
    multiSelectAttribute('servicios', 'Servicios', [
      'Bodas',
      'Eventos',
      'Retratos',
      'Producto',
      'Inmuebles',
      'Video',
      'Drone',
    ]),
    multiSelectAttribute('entrega', 'Entrega', [
      'Fotos editadas',
      'Álbum impreso',
      'Video editado',
    ]),
    booleanAttribute('estudio_propio', '¿Cuenta con estudio propio?'),
  ],
  'Animador de Eventos / DJ': [
    multiSelectAttribute('servicios', 'Servicios', [
      'DJ',
      'Animación',
      'Sonido',
      'Luces',
      'Karaoke',
      'Pantallas',
    ]),
    multiSelectAttribute('eventos', 'Eventos', [
      'Bodas',
      'Cumpleaños',
      'Corporativo',
      'Quinceañeras',
      'Fiestas infantiles',
    ]),
    booleanAttribute('equipo_propio', '¿Equipo de sonido propio?'),
  ],
};

// ── Runner ───────────────────────────────────────────────────────────────────
function normalizeOptions(
  options?: OptIn[],
): { value: string; label: string }[] {
  if (!options) return [];
  return options.map((o) =>
    Array.isArray(o) ? { value: o[0], label: o[1] } : { value: o, label: o },
  );
}

async function run() {
  await source.initialize();
  try {
    const workRepo = source.getRepository(Work);
    const attrRepo = source.getRepository(WorkAttribute);

    const works = await workRepo.find();
    let oficios = 0;
    let withSpecific = 0;
    let totalAttrs = 0;

    for (const work of works) {
      // Idempotente: borra atributos previos (cascada borra opciones).
      await attrRepo.delete({ workId: work.id });

      const specific = DEFS[work.name] ?? [];
      if (specific.length) withSpecific++;
      const attributeDefinitions: AttrDef[] = [...specific, ...COMMON];

      let order = 0;
      for (const definition of attributeDefinitions) {
        const options = normalizeOptions(definition.options).map(
          (option, i) => {
            const attributeOption = new WorkAttributeOption();
            attributeOption.uuid = uuidv4();
            attributeOption.value = option.value;
            attributeOption.label = option.label;
            attributeOption.sortOrder = i;
            return attributeOption;
          },
        );

        const workAttribute = attrRepo.create({
          uuid: uuidv4(),
          workId: work.id,
          key: definition.key,
          label: definition.label,
          type: definition.type,
          helpText: definition.helpText,
          unit: definition.unit,
          isFilterable: definition.filterable ?? true,
          sortOrder: order++,
          dependsOnKey: definition.dependsOnKey,
          dependsOnValue: definition.dependsOnValue,
          options,
        });
        await attrRepo.save(workAttribute); // cascada guarda opciones
        totalAttrs++;
      }
      oficios++;
    }

    console.log(
      `✅ Atributos sembrados: ${oficios} oficios (${withSpecific} con específicos), ${totalAttrs} atributos en total.`,
    );
  } catch (error: any) {
    console.error('Error en seed de atributos:', error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

run();
