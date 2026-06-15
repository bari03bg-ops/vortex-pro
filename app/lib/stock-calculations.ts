import { supabase } from '@/app/lib/supabase';

export interface VoyageVirtuelResult {
  revisionsCalculees: any[];
  updatesSituationArticle: any[];
  updatesPdrProgrammees: any[];
}

/**
 * MOTEUR VORTEX : Calcule la cascade entièrement en mémoire virtuelle,
 * prépare les objets pour l'affichage et les listes d'updates groupés pour Supabase.
 */
export function executerCascadeVirtuelle(
  sortedRevisions: any[],
  allPdrData: any[],
  stockInitialData: any[]
): VoyageVirtuelResult {
  // 1. Initialisation de la mémoire virtuelle du Stock
  const memoireStockVirtuel = new Map<string, { [key: string]: number }>();
  stockInitialData?.forEach((item) => {
    if (item.code_gse) {
      const codeGse = String(item.code_gse).trim().toUpperCase();
      const stockObj: { [key: string]: number } = {};
      for (let i = 1; i <= 11; i++) {
        stockObj[`qtt_stock_${i}`] = Number(item[`qtt_stock_${i}`]) || 0;
      }
      memoireStockVirtuel.set(codeGse, stockObj);
    }
  });

  const updatesSituationArticle: any[] = [];
  const updatesPdrProgrammees: any[] = [];

  // 2. Calcul en cascade purement virtuel
  const revisionsCalculees = sortedRevisions.map((rev, index) => {
    const n = index + 1;
    const colStockActuel = `qtt_stock_${n}`;
    const colStockSuivant = `qtt_stock_${n + 1}`;

    const revPdrs =
      allPdrData?.filter((p) => p.id_revision_planifiee === rev.id) || [];

    let totalQttRequise = 0;
    let totalQuantiteAllouee = 0;
    let articlesManquantsCompteur = 0;
    const listeArticlesManquantsPourConflit: any[] = [];

    const articlesTouchesCeTour = new Set<string>();

    revPdrs.forEach((pdr) => {
      const codeGse = pdr.code_gse
        ? String(pdr.code_gse).trim().toUpperCase()
        : '';
      if (!codeGse) return;

      articlesTouchesCeTour.add(codeGse);

      const itemStocks = memoireStockVirtuel.get(codeGse) || {};
      const currentStockN =
        itemStocks[colStockActuel] !== undefined
          ? itemStocks[colStockActuel]
          : 0;

      const qttRequise = Number(pdr.qtt) || 0;
      const allouee = Math.min(qttRequise, currentStockN);
      const manquante = qttRequise - allouee;

      totalQttRequise += qttRequise;
      totalQuantiteAllouee += allouee;

      if (manquante > 0) {
        articlesManquantsCompteur++;
        listeArticlesManquantsPourConflit.push({
          code_gse: codeGse,
          quantite_manquante: manquante,
        });
      }

      updatesPdrProgrammees.push({
        id: pdr.id,
        quantite_allouee: allouee,
        quantite_manquante: manquante,
        disponible: manquante === 0,
      });

      const resteStock = Math.max(0, currentStockN - allouee);
      if (!memoireStockVirtuel.has(codeGse))
        memoireStockVirtuel.set(codeGse, {});
      memoireStockVirtuel.get(codeGse)![colStockSuivant] = resteStock;
    });

    for (const [codeGse, itemStocks] of memoireStockVirtuel.entries()) {
      if (!articlesTouchesCeTour.has(codeGse)) {
        const stockInchange = itemStocks[colStockActuel] || 0;
        itemStocks[colStockSuivant] = stockInchange;
      }
    }

    const percent =
      totalQttRequise > 0
        ? Math.round((totalQuantiteAllouee / totalQttRequise) * 100)
        : 100;

    let logStatus: 'penurie' | 'faible' | 'correct' | 'optimal' = 'penurie';
    if (percent > 0 && percent <= 30) logStatus = 'faible';
    else if (percent > 30 && percent < 100) logStatus = 'correct';
    else if (percent === 100) logStatus = 'optimal';

    return {
      id: rev.id.toString(),
      turbine: rev.turbine,
      type: rev.type,
      date: rev.date_prevue || 'Non définie',
      date_prevue: rev.date_prevue,
      logisticsStatus: logStatus,
      articleManque: articlesManquantsCompteur,
      pdrProgress: { percent },
      articles_manquants: listeArticlesManquantsPourConflit,
    };
  });

  // 3. Préparer le paquet de mise à jour final pour situation_article_1
  for (const [codeGse, itemStocks] of memoireStockVirtuel.entries()) {
    const updateObj: any = { code_gse: codeGse };

    for (let i = 2; i <= sortedRevisions.length + 1; i++) {
      if (i <= 11) {
        updateObj[`qtt_stock_${i}`] =
          itemStocks[`qtt_stock_${i}`] !== undefined
            ? itemStocks[`qtt_stock_${i}`]
            : null;
      }
    }
    for (let i = sortedRevisions.length + 2; i <= 11; i++) {
      updateObj[`qtt_stock_${i}`] = null;
    }
    updatesSituationArticle.push(updateObj);
  }

  return {
    revisionsCalculees,
    updatesSituationArticle,
    updatesPdrProgrammees,
  };
}

/**
 * Sauvegarde les tableaux virtuels dans Supabase en arrière-plan sans bloquer l'UI
 */
export async function sauvegarderDonneesCalculees(
  revisionsCalculees: any[],
  updatesPdr: any[],
  updatesSituation: any[]
): Promise<void> {
  try {
    console.log('[Virtuel-Engine] Envoi des données vers Supabase...');

    // 1. Sauvegarde tableau_revision
    for (const rev of revisionsCalculees) {
      await supabase
        .from('tableau_revision')
        .update({
          disponibilite_pdr: `${rev.pdrProgress.percent}%`,
          article_manque: rev.articleManque,
          statut_logistique: rev.logisticsStatus,
        })
        .eq('id', Number(rev.id));
    }

    // 2. Sauvegarde pdr_revisions_programmees
    for (const pdr of updatesPdr) {
      await supabase
        .from('pdr_revisions_programmees')
        .update({
          quantite_allouee: pdr.quantite_allouee,
          quantite_manquante: pdr.quantite_manquante,
          disponible: pdr.disponible,
        })
        .eq('id', pdr.id);
    }

    // 3. Sauvegarde situation_article_1
    for (const sit of updatesSituation) {
      const { code_gse, ...columnsToUpdate } = sit;
      await supabase
        .from('situation_article_1')
        .update(columnsToUpdate)
        .eq('code_gse', code_gse);
    }

    // 4. Nettoyage des colonnes orphelines après la dernière révision
    const { data: revisionsRestantes } = await supabase
      .from('tableau_revision')
      .select('id')
      .eq('effectue', false);

    const nombreRevisions = revisionsRestantes?.length || 0;

    const colonnesAVider: { [key: string]: null } = {};
    for (let i = nombreRevisions + 2; i <= 11; i++) {
      colonnesAVider[`qtt_stock_${i}`] = null;
    }

    if (Object.keys(colonnesAVider).length > 0) {
      await supabase.from('situation_article_1').update(colonnesAVider);
    }

    console.log(
      '[Virtuel-Engine] ✅ Base de données Supabase synchronisée avec succès !'
    );
  } catch (err: any) {
    console.error('[Virtuel-Engine] Erreur écriture Supabase :', err.message);
  }
}
