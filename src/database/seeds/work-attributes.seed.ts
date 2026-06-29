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

const sel = (
  key: string,
  label: string,
  options: OptIn[],
  x: Partial<AttrDef> = {},
): AttrDef => ({ key, label, type: WorkAttributeType.SINGLE_SELECT, options, ...x });

const multi = (
  key: string,
  label: string,
  options: OptIn[],
  x: Partial<AttrDef> = {},
): AttrDef => ({ key, label, type: WorkAttributeType.MULTI_SELECT, options, ...x });

const bool = (key: string, label: string, x: Partial<AttrDef> = {}): AttrDef => ({
  key,
  label,
  type: WorkAttributeType.BOOLEAN,
  ...x,
});

const num = (
  key: string,
  label: string,
  unit: string,
  x: Partial<AttrDef> = {},
): AttrDef => ({ key, label, type: WorkAttributeType.NUMBER, unit, ...x });

// ── Atributos comunes (a casi todos los oficios) ────────────────────────────
const COMMON: AttrDef[] = [
  num('experiencia_anios', 'Años de experiencia', 'años', { filterable: true }),
  bool('a_domicilio', '¿Atendés a domicilio?'),
  bool('emergencias', '¿Atendés emergencias?'),
  bool('garantia', '¿Ofrecés garantía del trabajo?'),
  multi('formas_pago', 'Formas de pago', ['Efectivo', 'Transferencia', 'Tarjeta']),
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
    multi('tipo_instalacion', 'Tipo de instalación', [
      'Residencial',
      'Comercial',
      'Industrial',
    ]),
    multi('trabajos', '¿Qué trabajos realizás?', [
      'Instalaciones nuevas',
      'Reparaciones',
      'Cableado',
      'Paneles y breakers',
      'Iluminación',
      'Cámaras y redes',
    ]),
    bool('certificado', '¿Sos electricista certificado?'),
  ],
  'Plomero / Fontanero': [
    multi('trabajos', '¿Qué trabajos realizás?', [
      'Fugas',
      'Tuberías',
      'Inodoros y grifos',
      'Calentadores',
      'Destape de drenajes',
      'Cisternas y bombas',
    ]),
    multi('tipo', 'Tipo de servicio', ['Residencial', 'Comercial']),
  ],
  Carpintero: [
    multi('trabajos', '¿Qué trabajos realizás?', [
      'Muebles a medida',
      'Closets y cocinas',
      'Puertas',
      'Reparaciones',
      'Estructuras de madera',
    ]),
    multi('material', 'Materiales que trabajás', [
      'Madera sólida',
      'MDF / melamina',
      'Plywood',
    ]),
  ],
  'Albañil / Constructor': [
    multi('trabajos', '¿Qué trabajos realizás?', [
      'Muros',
      'Pisos y cerámica',
      'Cimientos',
      'Repellos',
      'Remodelaciones',
      'Techos',
    ]),
    sel('escala', 'Escala de obra', ['Pequeña', 'Mediana', 'Grande']),
  ],
  Pintor: [
    multi('superficie', 'Superficies', [
      'Interiores',
      'Exteriores',
      'Madera',
      'Metal',
    ]),
    multi('trabajos', '¿Qué incluye tu trabajo?', [
      'Pintura',
      'Empaste y preparación',
      'Texturizado',
      'Impermeabilizado',
    ]),
  ],
  Soldador: [
    multi('tipo_soldadura', 'Tipo de soldadura', ['Arco', 'MIG', 'TIG']),
    multi('trabajos', '¿Qué fabricás o reparás?', [
      'Portones y verjas',
      'Estructuras metálicas',
      'Rejas',
      'Reparaciones',
    ]),
  ],
  Cerrajero: [
    multi('trabajos', '¿Qué servicios das?', [
      'Apertura de cerraduras',
      'Duplicado de llaves',
      'Cambio de cerraduras',
      'Cerraduras de seguridad',
    ]),
    bool('atiende_autos', '¿Atendés cerrajería de autos?'),
  ],
  'Técnico de Aire Acondicionado': [
    multi('trabajos', '¿Qué servicios das?', [
      'Instalación',
      'Mantenimiento',
      'Recarga de gas',
      'Reparación',
    ]),
    multi('tipo_equipo', 'Tipo de equipo', [
      'Split',
      'Ventana',
      'Central',
      'Inverter',
    ]),
  ],
  Jardinero: [
    multi('trabajos', '¿Qué servicios das?', [
      'Poda',
      'Corte de césped',
      'Diseño y paisajismo',
      'Sistemas de riego',
      'Fumigación de jardín',
    ]),
  ],
  'Técnico de Electrodomésticos': [
    multi('equipos', '¿Qué equipos reparás?', [
      'Refrigeradora',
      'Lavadora',
      'Cocina',
      'Microondas',
      'Secadora',
      'Televisor',
    ]),
    multi('trabajos', 'Servicios', ['Reparación', 'Mantenimiento', 'Instalación']),
  ],
  'Fumigador / Control de Plagas': [
    multi('plagas', '¿Qué plagas controlás?', [
      'Cucarachas',
      'Roedores',
      'Termitas / comején',
      'Zancudos',
      'Hormigas',
      'Chinches',
    ]),
    sel('tipo_lugar', 'Tipo de lugar', ['Residencial', 'Comercial', 'Ambos']),
    bool('productos_organicos', '¿Usás productos orgánicos / pet-friendly?'),
  ],

  // ─── TRANSPORTE Y AUTOMOTRIZ ────────────────────────────────────────────────
  'Mecánico Automotriz a Domicilio': [
    multi('vehiculos', '¿Qué vehículos atendés?', ['Moto', 'Carro', 'Camión']),
    sel(
      'cilindrada',
      'Cilindrada de motos',
      ['Baja cilindrada', 'Alta cilindrada', 'Ambas'],
      { dependsOnKey: 'vehiculos', dependsOnValue: 'Moto' },
    ),
    multi('trabajos', '¿Qué trabajos realizás?', [
      'Mantenimiento general',
      'Frenos',
      'Motor',
      'Sistema eléctrico',
      'Suspensión',
      'Diagnóstico / scanner',
    ]),
    multi('marcas', 'Marcas en las que te especializás', MARCAS_VEHICULO),
    multi('transmision', 'Transmisión', ['Mecánica', 'Automática']),
  ],
  'Servicio de Mudanzas y Acarreos': [
    multi('tipo', 'Tipo de mudanza', ['Residencial', 'Oficina', 'Carga pesada']),
    multi('incluye', '¿Qué incluye?', [
      'Embalaje',
      'Carga y descarga',
      'Transporte',
      'Desarme y armado de muebles',
    ]),
    multi('vehiculo', 'Vehículo', ['Camión', 'Camioneta', 'Furgón']),
  ],
  Taxista: [
    multi('tipo_servicio', 'Tipo de servicio', [
      'Local',
      'Aeropuerto',
      'Interdepartamental',
      'Encomiendas',
    ]),
    num('capacidad_pasajeros', 'Capacidad de pasajeros', 'pasajeros'),
    bool('aire_acondicionado', '¿El vehículo tiene aire acondicionado?'),
  ],
  'Chofer Privado': [
    multi('tipo', 'Tipo de servicio', [
      'Personal',
      'Ejecutivo',
      'Eventos',
      'Turismo',
    ]),
    bool('vehiculo_propio', '¿Vehículo propio?'),
  ],

  // ─── CUIDADO (PERSONAS Y MASCOTAS) ──────────────────────────────────────────
  'Niñera / Cuidado Infantil': [
    multi('edades', '¿Qué edades cuidás?', [
      'Bebés (0-2)',
      'Preescolar (3-5)',
      'Escolar (6-12)',
    ]),
    multi('servicios', 'Servicios', [
      'Cuidado diurno',
      'Cuidado nocturno',
      'Apoyo con tareas',
      'Cocina para niños',
    ]),
    bool('primeros_auxilios', '¿Tenés curso de primeros auxilios?'),
  ],
  'Cuidador de Adultos Mayores': [
    multi('servicios', 'Servicios', [
      'Compañía',
      'Higiene y movilidad',
      'Administración de medicamentos',
      'Cocina',
      'Cuidado nocturno',
    ]),
    bool('formacion_salud', '¿Tenés formación en salud / enfermería?'),
  ],
  'Personal de Limpieza Doméstica': [
    multi('tipo', 'Tipo de limpieza', [
      'Casas',
      'Apartamentos',
      'Oficinas',
      'Limpieza profunda',
      'Post-construcción',
    ]),
    multi('frecuencia', 'Frecuencia', [
      'Una vez',
      'Semanal',
      'Quincenal',
      'Mensual',
    ]),
    bool('insumos_propios', '¿Llevás tus propios productos?'),
  ],
  'Paseador de Perros / Cuidado de Mascotas': [
    multi('servicios', 'Servicios', [
      'Paseos',
      'Guardería',
      'Hospedaje',
      'Visitas a domicilio',
    ]),
    multi('mascotas', 'Mascotas', ['Perros', 'Gatos', 'Otros']),
    multi('tamano', 'Tamaño que manejás', ['Pequeños', 'Medianos', 'Grandes']),
  ],

  // ─── BELLEZA Y CUIDADO PERSONAL ─────────────────────────────────────────────
  Barbero: [
    multi('servicios', 'Servicios', [
      'Corte',
      'Barba',
      'Diseños / freestyle',
      'Tinte',
      'Mascarillas',
      'Cejas',
    ]),
    bool('hace_disenos', '¿Hacés diseños?'),
    multi('atiende', 'Atendés a', ['Adultos', 'Niños']),
  ],
  'Estilista / Peluquero': [
    multi('servicios', 'Servicios', [
      'Corte',
      'Tinte',
      'Mechas / balayage',
      'Peinados',
      'Tratamientos',
      'Alisados',
      'Recogidos de evento',
    ]),
    multi('genero', 'Atendés', ['Mujer', 'Hombre', 'Unisex']),
  ],
  'Manicurista / Pedicurista': [
    multi('servicios', 'Servicios', [
      'Manicure',
      'Pedicure',
      'Uñas acrílicas',
      'Gel / semipermanente',
      'Nail art',
      'Spa de manos y pies',
    ]),
  ],
  'Masajista / Terapeuta de SPA': [
    multi('tipos', 'Tipos de masaje', [
      'Relajante',
      'Descontracturante',
      'Deportivo',
      'Piedras calientes',
      'Reflexología',
      'Drenaje linfático',
    ]),
    multi('lugar', 'Lugar de atención', ['En spa', 'A domicilio']),
  ],
  'Maquillador(a) Profesional': [
    multi('eventos', 'Especialidad', [
      'Novias',
      'Social / fiesta',
      'Editorial',
      'Caracterización',
      'Quinceañeras',
    ]),
    bool('incluye_peinado', '¿Incluís peinado?'),
  ],
  'Peluquero / Estilista Canino': [
    multi('servicios', 'Servicios', [
      'Baño',
      'Corte',
      'Deslanado',
      'Corte de uñas',
      'Limpieza dental',
    ]),
    multi('tamano', 'Tamaño de mascotas', ['Pequeños', 'Medianos', 'Grandes']),
  ],
  'Especialista en Pestañas y Cejas': [
    multi('servicios', 'Servicios', [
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
    multi('modalidad', 'Modalidad', ['Presencial', 'A domicilio', 'Teleconsulta']),
    multi('atiende', 'Atendés a', ['Niños', 'Adultos', 'Adultos mayores']),
    bool('acepta_seguro', '¿Aceptás seguro médico?'),
  ],
  Fisioterapeuta: [
    multi('areas', 'Áreas', [
      'Deportiva',
      'Ortopédica',
      'Neurológica',
      'Post-operatoria',
      'Geriátrica',
    ]),
    multi('lugar', 'Lugar de atención', ['En consultorio', 'A domicilio']),
  ],
  'Psicólogo(a)': [
    multi('enfoque', 'Enfoque', [
      'Cognitivo-conductual',
      'Psicoanálisis',
      'Humanista',
      'Sistémico / familiar',
    ]),
    multi('poblacion', 'Población', [
      'Niños',
      'Adolescentes',
      'Adultos',
      'Parejas',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  Nutricionista: [
    multi('areas', 'Áreas', [
      'Pérdida de peso',
      'Deportiva',
      'Clínica',
      'Vegetariana / vegana',
      'Infantil',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Dentista / Odontólogo': [
    multi('servicios', 'Servicios', [
      'Limpieza',
      'Resinas',
      'Extracciones',
      'Endodoncia',
      'Ortodoncia',
      'Blanqueamiento',
      'Prótesis',
    ]),
    bool('acepta_seguro', '¿Aceptás seguro?'),
  ],
  'Entrenador Personal / Personal Trainer': [
    multi('objetivos', 'Objetivos', [
      'Pérdida de peso',
      'Hipertrofia',
      'Tonificación',
      'Fuerza',
      'Resistencia',
    ]),
    multi('lugar', 'Lugar', ['Gimnasio', 'A domicilio', 'En línea']),
    multi('especialidad', 'Especialidad', [
      'Funcional',
      'Pesas',
      'HIIT',
      'Yoga',
      'Crossfit',
    ]),
  ],
  'Dentista / Odontólogo General': [
    multi('servicios', 'Servicios', [
      'Limpieza',
      'Resinas',
      'Extracciones',
      'Blanqueamiento',
      'Prótesis',
      'Urgencias',
    ]),
    bool('acepta_seguro', '¿Aceptás seguro?'),
  ],
  Ortodoncista: [
    multi('aparatos', 'Tratamientos', [
      'Brackets metálicos',
      'Brackets estéticos',
      'Ortodoncia invisible / alineadores',
      'Aparatos removibles',
    ]),
    multi('atiende', 'Atendés a', ['Niños', 'Adultos']),
  ],
  Endodoncista: [
    multi('servicios', 'Servicios', [
      'Tratamiento de conducto',
      'Retratamiento',
      'Microscopía',
      'Urgencias de dolor',
    ]),
    bool('acepta_seguro', '¿Aceptás seguro?'),
  ],
  'Podólogo': [
    multi('servicios', 'Servicios', [
      'Uñas encarnadas',
      'Pie diabético',
      'Callos y durezas',
      'Plantillas ortopédicas',
      'Hongos',
    ]),
  ],
  'Fisioterapeuta / Kinesiólogo': [
    multi('areas', 'Áreas', [
      'Deportiva',
      'Ortopédica',
      'Neurológica',
      'Respiratoria',
      'Post-operatoria',
    ]),
    multi('lugar', 'Lugar de atención', ['En consultorio', 'A domicilio']),
  ],
  Optometrista: [
    multi('servicios', 'Servicios', [
      'Examen de la vista',
      'Lentes de contacto',
      'Armazones',
      'Terapia visual',
    ]),
  ],
  'Dermatólogo': [
    multi('areas', 'Áreas', [
      'Clínica',
      'Estética',
      'Acné',
      'Cirugía menor',
      'Pediátrica',
    ]),
    bool('acepta_seguro', '¿Aceptás seguro?'),
  ],
  Pediatra: [
    multi('servicios', 'Servicios', [
      'Control de niño sano',
      'Vacunas',
      'Enfermedades comunes',
      'Recién nacidos',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'A domicilio', 'Teleconsulta']),
    bool('acepta_seguro', '¿Aceptás seguro?'),
  ],
  'Psicólogo Clínico': [
    multi('enfoque', 'Enfoque', [
      'Cognitivo-conductual',
      'Psicoanálisis',
      'Humanista',
      'Sistémico',
    ]),
    multi('atiende', 'Atendés', [
      'Ansiedad',
      'Depresión',
      'Trauma',
      'Parejas',
      'Adicciones',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Nutricionista Clínico': [
    multi('areas', 'Áreas', [
      'Diabetes',
      'Enfermedad renal',
      'Obesidad',
      'Trastornos digestivos',
      'Oncología',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Terapeuta del Lenguaje': [
    multi('areas', 'Áreas', [
      'Lenguaje infantil',
      'Habla / articulación',
      'Voz',
      'Post-ACV',
      'Deglución',
    ]),
    multi('poblacion', 'Población', ['Niños', 'Adultos']),
  ],
  'Entrenador Gym': [
    multi('especialidad', 'Especialidad', [
      'Pesas',
      'Funcional',
      'Crossfit',
      'Cardio',
      'HIIT',
    ]),
    multi('objetivos', 'Objetivos', [
      'Pérdida de peso',
      'Hipertrofia',
      'Fuerza',
      'Resistencia',
    ]),
  ],

  // ─── TECNOLOGÍA ─────────────────────────────────────────────────────────────
  'Desarrollador de Software': [
    multi('areas', 'Áreas', [
      'Web',
      'Móvil',
      'Backend / API',
      'E-commerce',
      'Software a medida',
      'Mantenimiento',
    ]),
    multi('tecnologias', 'Tecnologías', [
      'JavaScript / TypeScript',
      'React',
      'Node',
      'Python',
      'PHP / Laravel',
      '.NET',
      'WordPress',
    ]),
    multi('modalidad', 'Modalidad', ['Remoto', 'Presencial']),
  ],
  'Técnico de Computadoras y Celulares': [
    multi('equipos', 'Equipos', [
      'Laptops',
      'PC de escritorio',
      'Celulares',
      'Tablets',
      'Impresoras',
    ]),
    multi('servicios', 'Servicios', [
      'Reparación de hardware',
      'Software / formateo',
      'Cambio de pantalla',
      'Recuperación de datos',
      'Limpieza y mantenimiento',
    ]),
  ],
  'Diseñador(a) Gráfico': [
    multi('servicios', 'Servicios', [
      'Logos y branding',
      'Redes sociales',
      'Flyers y afiches',
      'Editorial',
      'Empaques',
      'Ilustración',
    ]),
    multi('software', 'Herramientas', [
      'Photoshop',
      'Illustrator',
      'InDesign',
      'Figma',
      'Canva',
    ]),
  ],
  'Especialista en Marketing Digital': [
    multi('servicios', 'Servicios', [
      'Manejo de redes',
      'Pauta / ads',
      'SEO',
      'Email marketing',
      'Creación de contenido',
      'Estrategia',
    ]),
    multi('plataformas', 'Plataformas', [
      'Facebook / Instagram',
      'Google',
      'TikTok',
      'LinkedIn',
    ]),
  ],

  // ─── EDUCACIÓN ──────────────────────────────────────────────────────────────
  'Profesor de Idiomas': [
    multi('idiomas', 'Idiomas', [
      'Inglés',
      'Español',
      'Francés',
      'Portugués',
      'Italiano',
      'Alemán',
    ]),
    multi('nivel', 'Niveles', [
      'Básico',
      'Intermedio',
      'Avanzado',
      'Conversacional',
      'Preparación de exámenes',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
    multi('formato', 'Formato', ['Individual', 'Grupal']),
  ],
  'Tutor Académico (Matemáticas/Ciencias)': [
    multi('materias', 'Materias', [
      'Matemáticas',
      'Física',
      'Química',
      'Biología',
      'Estadística',
    ]),
    multi('nivel', 'Nivel', ['Primaria', 'Secundaria', 'Universitario']),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],
  'Instructor de Música': [
    multi('instrumentos', 'Instrumentos', [
      'Guitarra',
      'Piano / teclado',
      'Canto',
      'Batería',
      'Bajo',
      'Violín',
    ]),
    multi('nivel', 'Nivel', ['Principiante', 'Intermedio', 'Avanzado']),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
  ],

  // ─── LEGAL Y FINANZAS ───────────────────────────────────────────────────────
  'Contador Público': [
    multi('servicios', 'Servicios', [
      'Contabilidad mensual',
      'Declaraciones de impuestos',
      'Nómina / planilla',
      'Estados financieros',
      'Constitución de empresas',
    ]),
    multi('clientes', 'Clientes', ['Personas', 'PYMES', 'Empresas']),
  ],
  'Abogado / Consultor Legal': [
    multi('areas', 'Áreas de práctica', [
      'Civil',
      'Penal',
      'Familia',
      'Laboral',
      'Mercantil',
      'Notarial',
      'Migratorio',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
    bool('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Traductor / Intérprete': [
    multi('idiomas', 'Combinaciones de idioma', [
      'Inglés-Español',
      'Español-Inglés',
      'Francés',
      'Portugués',
      'Italiano',
      'Alemán',
    ]),
    multi('tipo', 'Tipo', [
      'Documentos',
      'Traducción jurada / legal',
      'Interpretación simultánea',
      'Subtítulos',
    ]),
    bool('certificado', '¿Traductor certificado?'),
  ],
  'Abogado Penalista': [
    multi('servicios', 'Servicios', [
      'Defensa penal',
      'Delitos económicos',
      'Violencia intrafamiliar',
      'Excarcelaciones',
      'Recursos y apelaciones',
    ]),
    bool('disponibilidad_24h', '¿Disponibilidad 24/7?'),
    bool('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Abogado de Familia': [
    multi('servicios', 'Servicios', [
      'Divorcios',
      'Pensión alimenticia',
      'Custodia',
      'Adopciones',
      'Sucesiones',
    ]),
    multi('modalidad', 'Modalidad', ['Presencial', 'En línea']),
    bool('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Abogado Laboral': [
    multi('servicios', 'Servicios', [
      'Liquidaciones',
      'Despidos',
      'Demandas laborales',
      'Asesoría a empresas',
      'Riesgos laborales',
    ]),
    multi('representa', 'Representás a', ['Trabajadores', 'Empresas']),
    bool('primera_consulta_gratis', '¿Primera consulta gratis?'),
  ],
  'Abogado Civil y Comercial': [
    multi('servicios', 'Servicios', [
      'Contratos',
      'Cobros judiciales',
      'Propiedades / inmuebles',
      'Sociedades',
      'Daños y perjuicios',
    ]),
    multi('clientes', 'Clientes', ['Personas', 'Empresas']),
  ],
  'Abogado Notario Público': [
    multi('servicios', 'Servicios', [
      'Escrituras',
      'Poderes',
      'Compraventas',
      'Constitución de sociedades',
      'Autenticaciones',
      'Testamentos',
    ]),
  ],
  'Contador General': [
    multi('servicios', 'Servicios', [
      'Registros contables',
      'Estados financieros',
      'Conciliaciones',
      'Nómina',
      'Cuentas por pagar / cobrar',
    ]),
    multi('clientes', 'Clientes', ['PYMES', 'Empresas', 'Personas']),
  ],
  'Contador Tributario': [
    multi('servicios', 'Servicios', [
      'Declaraciones DGI',
      'Planificación fiscal',
      'IVA / IR',
      'Defensa ante fiscalizaciones',
      'Cierre fiscal',
    ]),
    multi('clientes', 'Clientes', ['Personas', 'PYMES', 'Empresas']),
  ],
  'Auditor Financiero': [
    multi('tipo', 'Tipo de auditoría', [
      'Financiera',
      'Interna',
      'Forense',
      'Tributaria',
      'Control interno',
    ]),
    multi('sector', 'Sector', ['Privado', 'ONG', 'Público']),
  ],
  'Asesor Financiero y de Negocios': [
    multi('servicios', 'Servicios', [
      'Planes de negocio',
      'Inversiones',
      'Finanzas personales',
      'Reestructuración',
      'Búsqueda de financiamiento',
    ]),
    multi('clientes', 'Clientes', ['Personas', 'Emprendedores', 'Empresas']),
  ],

  // ─── EVENTOS Y GASTRONOMÍA ──────────────────────────────────────────────────
  'Cocinero / Chef a Domicilio': [
    multi('servicios', 'Servicios', [
      'Cenas privadas',
      'Eventos',
      'Meal prep semanal',
      'Clases de cocina',
      'Catering',
    ]),
    multi('cocina', 'Tipo de cocina', [
      'Nacional',
      'Internacional',
      'Italiana',
      'Asiática',
      'Parrilla',
      'Repostería',
      'Vegetariana',
    ]),
    num('comensales_max', 'Comensales máximos', 'personas'),
  ],
  'Pastelero / Repostero': [
    multi('productos', 'Productos', [
      'Pasteles',
      'Cupcakes',
      'Postres',
      'Mesa de dulces',
      'Galletas decoradas',
      'Panadería',
    ]),
    multi('ocasiones', 'Ocasiones', [
      'Cumpleaños',
      'Bodas',
      'Baby shower',
      'Corporativo',
    ]),
    multi('opciones_especiales', 'Opciones especiales', [
      'Sin azúcar',
      'Sin gluten',
      'Veganos',
    ]),
  ],
  'Fotógrafo / Videógrafo': [
    multi('servicios', 'Servicios', [
      'Bodas',
      'Eventos',
      'Retratos',
      'Producto',
      'Inmuebles',
      'Video',
      'Drone',
    ]),
    multi('entrega', 'Entrega', [
      'Fotos editadas',
      'Álbum impreso',
      'Video editado',
    ]),
    bool('estudio_propio', '¿Contás con estudio propio?'),
  ],
  'Animador de Eventos / DJ': [
    multi('servicios', 'Servicios', [
      'DJ',
      'Animación',
      'Sonido',
      'Luces',
      'Karaoke',
      'Pantallas',
    ]),
    multi('eventos', 'Eventos', [
      'Bodas',
      'Cumpleaños',
      'Corporativo',
      'Quinceañeras',
      'Fiestas infantiles',
    ]),
    bool('equipo_propio', '¿Equipo de sonido propio?'),
  ],
};

// ── Runner ───────────────────────────────────────────────────────────────────
function normalizeOptions(options?: OptIn[]): { value: string; label: string }[] {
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
      const all: AttrDef[] = [...specific, ...COMMON];

      let order = 0;
      for (const def of all) {
        const options = normalizeOptions(def.options).map((o, i) => {
          const opt = new WorkAttributeOption();
          opt.uuid = uuidv4();
          opt.value = o.value;
          opt.label = o.label;
          opt.sortOrder = i;
          return opt;
        });

        const attr = attrRepo.create({
          uuid: uuidv4(),
          workId: work.id,
          key: def.key,
          label: def.label,
          type: def.type,
          helpText: def.helpText,
          unit: def.unit,
          isFilterable: def.filterable ?? true,
          sortOrder: order++,
          dependsOnKey: def.dependsOnKey,
          dependsOnValue: def.dependsOnValue,
          options,
        });
        await attrRepo.save(attr); // cascada guarda opciones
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
