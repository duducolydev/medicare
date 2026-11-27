import mongoose, { Schema } from 'mongoose';

/**
 * Compteurs de numérotation (factures, dispensations, admissions…).
 *
 * Remplace les `countDocuments() + 1` : ce calcul réutilise un numéro déjà
 * attribué dès qu'un enregistrement est supprimé, ce qui fait échouer la
 * création suivante sur la contrainte d'unicité. Le compteur ne recule jamais
 * et `$inc` est atomique, donc deux créations simultanées ne peuvent pas
 * obtenir le même numéro.
 */

interface ICounter {
  _id: string;      // clé de séquence, ex. « invoice:2026 »
  seq: number;
}

const counterSchema = new Schema<ICounter>({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 0 },
});

export const Counter = mongoose.model<ICounter>('Counter', counterSchema);

/**
 * Numéro suivant d'une séquence, au format `<prefix><seq sur `pad` chiffres>`.
 *
 * @param key      identifiant de la séquence (unique par type et par année)
 * @param prefix   préfixe du numéro, ex. « FAC-2026- »
 * @param pad      nombre de chiffres, ex. 4 → 0007
 * @param existing compte les numéros déjà présents, pour initialiser le compteur
 *                 sur une base existante (appelé une seule fois par séquence)
 */
export async function nextSequence(
  key: string,
  prefix: string,
  pad = 4,
  existing?: () => Promise<number>,
): Promise<string> {
  // Première utilisation de cette séquence : repartir du maximum déjà attribué
  if (existing && !(await Counter.exists({ _id: key }))) {
    const start = await existing();
    await Counter.updateOne({ _id: key }, { $setOnInsert: { seq: start } }, { upsert: true });
  }

  const counter = await Counter.findByIdAndUpdate(
    key,
    { $inc: { seq: 1 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );

  return `${prefix}${String(counter!.seq).padStart(pad, '0')}`;
}

/**
 * Compte les documents dont le champ `field` commence par `prefix`
 * et renvoie le plus grand numéro de séquence trouvé.
 * Sert à initialiser un compteur sur une base déjà remplie.
 */
export async function maxExistingSeq(
  model: mongoose.Model<any>,
  field: string,
  prefix: string,
): Promise<number> {
  const docs = await model
    .find({ [field]: { $regex: `^${prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` } }, { [field]: 1 })
    .lean();
  let max = 0;
  for (const d of docs) {
    const seq = parseInt(String((d as any)[field]).slice(prefix.length), 10);
    if (Number.isFinite(seq) && seq > max) max = seq;
  }
  return max;
}
