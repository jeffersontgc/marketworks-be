import source from '../../../ormconfig';
import { WorkAttribute } from '../../works/entities/work-attribute.entity';

/**
 * Corrige los labels de atributos de "vos" (2da persona, dirigido al profesional)
 * a 3ra persona / usted, para que se lean bien tanto en el formulario del
 * profesional como en el detalle que ve el CLIENTE.
 *
 *   yarn db:fix:attribute-labels
 *
 * Actualiza SOLO la columna `label` en sitio (no borra filas), por lo que NO
 * afecta los valores de atributos ya guardados en los servicios.
 */

// Mismo orden de reemplazos aplicado al seed (literal, secuencial).
const FIXES: [string, string][] = [
  ['Tamaño que manejás', 'Tamaños que maneja'],
  ['¿Qué servicios das?', '¿Qué servicios ofrece?'],
  ['realizás', 'realiza'],
  ['trabajás', 'trabaja'],
  ['fabricás', 'fabrica'],
  ['reparás', 'repara'],
  ['controlás', 'controla'],
  ['cuidás', 'cuida'],
  ['especializás', 'especializa'],
  ['Aceptás', 'Acepta'],
  ['Ofrecés', 'Ofrece'],
  ['Hacés', 'Hace'],
  ['Representás', 'Representa'],
  ['Contás', 'Cuenta'],
  ['Atendés', 'Atiende'],
  ['atendés', 'atiende'],
  ['¿Sos ', '¿Es '],
  ['¿Qué incluye tu trabajo?', '¿Qué incluye el trabajo?'],
  ['¿Usás productos orgánicos', '¿Usa productos orgánicos'],
  ['Marcas en las que te especializa', 'Marcas en las que se especializa'],
  ['¿Tenés curso de primeros auxilios?', '¿Tiene curso de primeros auxilios?'],
  ['¿Tenés formación en salud', '¿Tiene formación en salud'],
  ['¿Llevás tus propios productos?', '¿Lleva sus propios productos?'],
  ['¿Incluís peinado?', '¿Incluye peinado?'],
];

const fixLabel = (label: string): string => {
  let fixedLabel = label;
  for (const [from, to] of FIXES) fixedLabel = fixedLabel.split(from).join(to);
  return fixedLabel;
};

async function run() {
  await source.initialize();
  try {
    const repo = source.getRepository(WorkAttribute);
    const attrs = await repo.find();
    let changed = 0;

    for (const a of attrs) {
      const next = fixLabel(a.label);
      if (next !== a.label) {
        await repo.update({ id: a.id }, { label: next });
        changed++;
      }
    }

    console.log(
      `✅ Labels corregidos: ${changed} de ${attrs.length} atributos actualizados (en sitio, sin borrar).`,
    );
  } catch (error: any) {
    console.error('Error corrigiendo labels:', error.message);
    process.exitCode = 1;
  } finally {
    if (source.isInitialized) await source.destroy();
  }
}

run();
