import * as XLSX from 'xlsx';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  'https://zgrblqsecvtjihcmgnwp.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_LhQenakpdTjSAcrsgs1jbw_jos-Jtso';

const supabase = createClient(supabaseUrl, supabaseAnonKey);

interface ImportResult {
  success: boolean;
  projectId?: string;
  error?: string;
}

export async function importMSProjectTemplate(
  xlsxContent: string, // base64
  turbineModel: string,
  revisionType: string
): Promise<ImportResult> {
  try {
    // 1. Décoder le base64 et lire le fichier Excel
    const buffer = Buffer.from(xlsxContent, 'base64');
    const workbook = XLSX.read(buffer, { type: 'buffer' });

    // 2. Lire les 3 feuilles
    const tachesSheet = workbook.Sheets['Table_tâches'];
    const ressourcesSheet = workbook.Sheets['Table_ressources'];
    const affectationSheet = workbook.Sheets['Table_affectation'];

    if (!tachesSheet) {
      throw new Error(
        "Feuille 'Table_tâches' introuvable dans le fichier Excel."
      );
    }

    const taches: any[] = XLSX.utils.sheet_to_json(tachesSheet);
    const ressources: any[] = ressourcesSheet
      ? XLSX.utils.sheet_to_json(ressourcesSheet)
      : [];
    const affectations: any[] = affectationSheet
      ? XLSX.utils.sheet_to_json(affectationSheet)
      : [];

    // 3. Insertion du projet principal
    const { data: projectData, error: projectError } = await supabase
      .from('projects')
      .insert([
        {
          name: `Template - ${turbineModel} - ${revisionType}`,
          turbine_model: turbineModel.slice(-2),
          revision_type: revisionType,
          is_template: true,
          status: 'Template',
        },
      ])
      .select()
      .single();

    if (projectError) throw projectError;
    const projectId = projectData.id;

    // 4. Insertion des Tâches
    if (taches.length > 0) {
      const tachesToInsert = taches
        .filter((t) => t['Nom'] && String(t['Nom']).trim() !== '')
        .map((t) => ({
          project_id: projectId,
          'N°': t['N°'] ?? null,
          Actif: t['Actif'] ?? null,
          'Mode Tâche': t['Mode Tâche'] ?? null,
          Nom: String(t['Nom']).trim(),
          Durée: t['Durée'] ?? null,
          Début: parseExcelDate(t['Début']),
          Fin: parseExcelDate(t['Fin']),
          Prédécesseurs: t['Prédécesseurs'] ? String(t['Prédécesseurs']) : null,
          'Niveau hiérarchique': t['Niveau hiérarchique'] ?? null,
          Remarques: t['Remarques'] ?? null,
        }));

      const { error: tacheError } = await supabase
        .from('Table_tâches')
        .insert(tachesToInsert);

      if (tacheError) throw tacheError;
    }

    // 5. Insertion des Ressources
    if (ressources.length > 0) {
      const ressourcesToInsert = ressources
        .filter((r) => r['Nom'] && String(r['Nom']).trim() !== '')
        .map((r) => ({
          project_id: projectId,
          'N°': r['N°'] ?? null,
          Nom: String(r['Nom']).trim(),
          Initiales: r['Initiales'] ?? null,
          Type: r['Type'] ?? null,
          'Étiquette Matériau': r['Étiquette Matériau'] ?? null,
          Groupe: r['Groupe'] ?? null,
          'Adresse de messagerie': r['Adresse de messagerie'] ?? null,
          'Compte de connexion utilisateur':
            r['Compte de connexion utilisateur'] ?? null,
          'Capacité max': r['Capacité max'] ?? null,
          'Taux standard': r['Taux standard'] ?? null,
          'Coût par utilisation': r['Coût par utilisation'] ?? null,
          Remarques: r['Remarques'] ?? null,
        }));

      const { error: resError } = await supabase
        .from('Table_ressources')
        .insert(ressourcesToInsert);

      if (resError) throw resError;
    }

    // 6. Insertion des Affectations
    if (affectations.length > 0) {
      const affectationsToInsert = affectations
        .filter((a) => a['Nom de la tâche'] && a['Nom de la ressource'])
        .map((a) => ({
          project_id: projectId,
          'Nom de la tâche': String(a['Nom de la tâche']).trim(),
          'Nom de la ressource': String(a['Nom de la ressource']).trim(),
          '% travail achevé': a['% travail achevé'] ?? null,
          Travail: a['Travail'] ?? null,
          Capacité: a['Capacité'] ?? null,
        }));

      const { error: affError } = await supabase
        .from('Table_affectation')
        .insert(affectationsToInsert);

      if (affError) throw affError;
    }

    // 7. Traitement des Prédécesseurs (extrait depuis Table_tâches)
    const predLinks: any[] = [];

    taches.forEach((t) => {
      if (t['Prédécesseurs'] && t['N°']) {
        const predsRaw = String(t['Prédécesseurs']);
        // Peut contenir plusieurs prédécesseurs séparés par ";"
        predsRaw.split(';').forEach((predStr) => {
          const trimmed = predStr.trim();
          if (!trimmed) return;

          // Détection du type de liaison (FS, FF, SS, SF) et décalage (ex: "5FS+2j")
          const match = trimmed.match(/^(\d+)(FS|FF|SS|SF)?([+-]\d+.*)?$/i);
          if (match) {
            predLinks.push({
              project_id: projectId,
              'ID Tâche': t['N°'],
              'ID Prédécesseur': parseInt(match[1], 10),
              'Type de liaison': match[2] ? match[2].toUpperCase() : 'FS',
              Décalage: match[3] ? match[3].trim() : null,
            });
          }
        });
      }
    });

    if (predLinks.length > 0) {
      const { error: predError } = await supabase
        .from('Table_prédécesseurs')
        .insert(predLinks);

      if (predError) throw predError;
    }

    return { success: true, projectId };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
function parseExcelDate(dateStr: any): string | null {
  if (!dateStr) return null;

  try {
    const frenchMonths: { [key: string]: string } = {
      Janvier: '01',
      Février: '02',
      Mars: '03',
      Avril: '04',
      Mai: '05',
      Juin: '06',
      Juillet: '07',
      Août: '08',
      Septembre: '09',
      Octobre: '10',
      Novembre: '11',
      Décembre: '12',
    };

    const str = String(dateStr).trim();
    // Format : "06 Juin 2022 7:00 AM"
    const match = str.match(
      /(\d{1,2})\s+(\w+)\s+(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?/i
    );

    if (match) {
      const day = match[1].padStart(2, '0');
      const month = frenchMonths[match[2]] || '01';
      const year = match[3];
      let hour = parseInt(match[4]);
      const minute = match[5];
      const ampm = match[6];

      if (ampm?.toUpperCase() === 'PM' && hour !== 12) hour += 12;
      if (ampm?.toUpperCase() === 'AM' && hour === 12) hour = 0;

      return `${year}-${month}-${day}T${String(hour).padStart(
        2,
        '0'
      )}:${minute}:00`;
    }

    return null;
  } catch {
    return null;
  }
}
