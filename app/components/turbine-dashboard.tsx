'use client';

import { useState, useEffect } from 'react';
import { Sidebar } from './sidebar';
import { KPICards } from './kpi-cards';
import { RevisionTable } from './revision-table';
import { StockConflictSection } from './stock-conflict-section';
import { PlanRevisionModal } from './plan-revision-modal';
import { Loader2 } from 'lucide-react';
import AdminImportPage from '@/app/components/admin/page';

// Importation du nouveau composant d'affichage de planning
import PlanningComponent from './planning/page';

import { supabase } from '@/app/lib/supabase';
import {
  executerCascadeVirtuelle,
  sauvegarderDonneesCalculees,
} from '@/app/lib/stock-calculations';

export default function TurbineDashboard() {
  const [isPlanRevisionOpen, setIsPlanRevisionOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Nouvel état pour piloter dynamiquement l'onglet actif
  const [activeTab, setActiveTab] = useState('dashboard');

  const [revisions, setRevisions] = useState<any[]>([]);
  const [catalogue, setCatalogue] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const handleRefreshData = () => {
    setRefreshKey((prevKey) => prevKey + 1);
  };

  // 1. CHARGEMENT INITIAL + CALCUL VIRTUEL INSTANTANÉ POUR L'AFFICHAGE
  useEffect(() => {
    async function loadDashboardData() {
      try {
        setLoading(true);

        const { data: revisionsData, error: repError } = await supabase
          .from('tableau_revision')
          .select('*')
          .eq('effectue', 'false');
        if (repError) throw repError;

        const { data: allPdrData, error: pdrError } = await supabase
          .from('pdr_revisions_programmees')
          .select(
            'id, id_revision_planifiee, code_gse, qtt, quantite_allouee, quantite_manquante'
          );
        if (pdrError) throw pdrError;

        const { data: stockData, error: stockError } = await supabase
          .from('situation_article_1')
          .select('*');
        if (stockError) throw stockError;

        const { data: catData, error: catErr } = await supabase
          .from('pdr_catalogue_general')
          .select('code_gse, code_np, description');
        if (catErr) throw catErr;

        if (!revisionsData || revisionsData.length === 0) {
          setRevisions([]);
          setCatalogue(catData || []);

          // Nettoyage : vider toutes les colonnes sauf qtt_stock_1
          const colonnesAVider: { [key: string]: null } = {};
          for (let i = 2; i <= 11; i++) {
            colonnesAVider[`qtt_stock_${i}`] = null;
          }
          await supabase
            .from('situation_article_1')
            .update(colonnesAVider)
            .neq('code_gse', ''); // force l'application sur toutes les lignes

          return;
        }

        const sortedRevisionsRaw = [...revisionsData].sort((a, b) => {
          if (!a.date_prevue) return 1;
          if (!b.date_prevue) return -1;
          return a.date_prevue.localeCompare(b.date_prevue);
        });

        const resultatVirtuel = executerCascadeVirtuelle(
          sortedRevisionsRaw,
          allPdrData || [],
          stockData || []
        );

        setRevisions(resultatVirtuel.revisionsCalculees);
        setCatalogue(catData || []);
        setError(null);

        sauvegarderDonneesCalculees(
          resultatVirtuel.revisionsCalculees,
          resultatVirtuel.updatesPdrProgrammees,
          resultatVirtuel.updatesSituationArticle
        );
      } catch (err: any) {
        console.error('Erreur moteur virtuel VORTEX :', err);
        setError(err.message || 'Échec du chargement.');
      } finally {
        setLoading(false);
      }
    }

    loadDashboardData();
  }, [refreshKey]);

  // 2. PLANIFICATION : AJOUT DES PIÈCES DEPUIS CATALOGUE ET RE-CALCUL VIRTUEL
  const handlePlanRevisionSuccess = async () => {
    try {
      setLoading(true);

      const { data: toutesRevisions } = await supabase
        .from('tableau_revision')
        .select('*')
        .eq('effectue', 'false');

      if (!toutesRevisions) return;

      const sorted = [...toutesRevisions].sort((a, b) =>
        (a.date_prevue || '').localeCompare(b.date_prevue || '')
      );

      const { data: existingPdr } = await supabase
        .from('pdr_revisions_programmees')
        .select('id_revision_planifiee');
      const idsAvecPdr = new Set(
        existingPdr?.map((p) => p.id_revision_planifiee)
      );
      const nouvelleRevision = sorted.find((r) => !idsAvecPdr.has(r.id));

      if (nouvelleRevision) {
        const typeTurbine = nouvelleRevision.turbine.slice(-2).toUpperCase();

        // Rang chronologique de la nouvelle révision (1-based) → colonne stock à lire
        const rang = sorted.indexOf(nouvelleRevision) + 1;
        const colStockActuel = `qtt_stock_${rang}`;

        const { data: piecesType } = await supabase
          .from('pdr_catalogue_general')
          .select('code_gse, qtt')
          .eq('turbine', typeTurbine)
          .eq('type', nouvelleRevision.type);

        if (piecesType && piecesType.length > 0) {
          const codesGse = piecesType.map((p) => p.code_gse);
          const { data: stockData } = await supabase
            .from('situation_article_1')
            .select(`code_gse, ${colStockActuel}`)
            .in('code_gse', codesGse);

          const stockMap = new Map(
            stockData?.map((s) => [
              String(s.code_gse).trim().toUpperCase(),
              Number(s[colStockActuel]) || 0,
            ])
          );

          const rowsToInsert = piecesType.map((piece) => {
            const codeGse = String(piece.code_gse).trim().toUpperCase();
            const qttRequise = Number(piece.qtt) || 0;
            const currentStockN = stockMap.get(codeGse) || 0;
            const allouee = Math.min(qttRequise, currentStockN);
            const marquante = qttRequise - allouee;

            return {
              id_revision_planifiee: nouvelleRevision.id,
              code_gse: piece.code_gse,
              qtt: qttRequise,
              quantite_allouee: allouee,
              quantite_manquante: marquante,
              disponible: marquante === 0,
            };
          });

          const { error: insErr } = await supabase
            .from('pdr_revisions_programmees')
            .insert(rowsToInsert);
          if (insErr) throw insErr;
        }
      }

      handleRefreshData();
    } catch (err: any) {
      console.error("Erreur à l'ajout de révision :", err);
      setLoading(false);
    }
  };

  // 3. SUPPRESSION D'UNE RÉVISION EN CASCADE
  const handleDeleteRevision = async (idRevisionSupprimee: number) => {
    try {
      setLoading(true);

      const { data: toutesRevisions, error: fetchError } = await supabase
        .from('tableau_revision')
        .select('id, date_prevue')
        .eq('effectue', 'false')
        .order('date_prevue', { ascending: true });

      if (fetchError) throw fetchError;
      if (!toutesRevisions) return;

      const indexSupprimee = toutesRevisions.findIndex(
        (r) => r.id === idRevisionSupprimee
      );
      if (indexSupprimee === -1) return;

      const rangDansStock = indexSupprimee + 1;
      const idsASupprimer = toutesRevisions
        .slice(indexSupprimee)
        .map((r) => r.id);

      const { error: pdrError } = await supabase
        .from('pdr_revisions_programmees')
        .delete()
        .in('id_revision_planifiee', idsASupprimer);
      if (pdrError) throw pdrError;

      const { error: revError } = await supabase
        .from('tableau_revision')
        .delete()
        .in('id', idsASupprimer);
      if (revError) throw revError;

      const colonnesAVider: { [key: string]: null } = {};
      for (let i = rangDansStock + 1; i <= 11; i++) {
        colonnesAVider[`qtt_stock_${i}`] = null;
      }

      if (Object.keys(colonnesAVider).length > 0) {
        const { error: stockError } = await supabase
          .from('situation_article_1')
          .update(colonnesAVider);
        if (stockError) throw stockError;
      }

      handleRefreshData();
    } catch (err: any) {
      console.error('Erreur suppression en cascade :', err);
      setLoading(false);
    }
  };

  return (
    <div className="flex h-screen bg-slate-900">
      {/* Passage des propriétés d'état à la barre latérale pour la navigation par onglet */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onPlanRevision={() => setIsPlanRevisionOpen(true)}
      />

      <main className="flex-1 overflow-auto">
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800">
          {/* Rendu conditionnel des fenêtres d'affichage */}
          {activeTab === 'dashboard' ? (
            <>
              {/* VUE DU DASHBOARD GÉNÉRAL */}
              <div className="sticky top-0 z-20 bg-slate-900/80 backdrop-blur-sm border-b border-slate-700/50 p-6">
                <h1 className="text-3xl font-bold text-white">
                  Dashboard Turbines
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  Moteur de calcul en mémoire virtuelle (VORTEX-Engine)
                </p>
              </div>

              <div className="p-6 space-y-8">
                <section>
                  <KPICards revisions={revisions} />
                </section>

                {loading ? (
                  <div className="flex items-center justify-center p-12 text-slate-400 gap-2 bg-slate-900/50 rounded-xl border border-slate-800">
                    <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                    <span>
                      Synchronisation du stock en mémoire virtuelle...
                    </span>
                  </div>
                ) : error ? (
                  <div className="p-4 bg-red-500/10 text-red-400 rounded-xl">
                    {error}
                  </div>
                ) : (
                  <>
                    <section>
                      <RevisionTable
                        revisions={revisions}
                        onRefresh={handleRefreshData}
                        onDelete={handleDeleteRevision}
                      />
                    </section>
                    <section>
                      <StockConflictSection
                        revisions={revisions}
                        catalogue={catalogue}
                      />
                    </section>
                  </>
                )}
              </div>
            </>
          ) : activeTab === 'planning' ? (
            /* VUE DE LA FENÊTRE DU PROGRAMME DE RÉVISION (GANTT & RESSOURCES) */
            <div className="p-6">
              <PlanningComponent
                onBackToDashboard={() => setActiveTab('dashboard')}
              />
            </div>
          ) : activeTab === 'admin' ? (
            /* VUE D'IMPORT XLSX */
            <div className="p-6">
              <AdminImportPage />
            </div>
          ) : (
            /* FALLBACK POUR LES AUTRES ONGLETS EN COURS DE DÉVELOPPEMENT */
            <div className="p-12 text-center text-slate-400">
              Fenêtre ou vue en cours de construction...
            </div>
          )}
        </div>
      </main>

      <PlanRevisionModal
        isOpen={isPlanRevisionOpen}
        onClose={() => setIsPlanRevisionOpen(false)}
        onRefresh={handlePlanRevisionSuccess}
      />
    </div>
  );
}
