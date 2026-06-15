'use client';

import { supabase } from '@/app/lib/supabase';
import { recalculerTousLesStocks } from '@/app/lib/stock-calculations';
import { Badge } from '../components/ui/badge';
import { Card } from '../components/ui/card';
import { Progress } from '../components/ui/progress';

interface RevisionPropsItem {
  id: string;
  turbine: string;
  type: string;
  date: string;
  logisticsStatus: 'penurie' | 'faible' | 'correct' | 'optimal';
  articleManque: number;
  pdrProgress: {
    percent: number;
  };
}

interface RevisionTableProps {
  revisions: RevisionPropsItem[];
  onRefresh: () => void;
}

export function RevisionTable({
  revisions = [],
  onRefresh,
}: RevisionTableProps) {
  async function handleDeleteRevision(id: string) {
    if (!confirm('Confirmer la suppression ?')) return;
    try {
      await supabase
        .from('pdr_revisions_programmees')
        .delete()
        .eq('id_revision_planifiee', id);

      await supabase.from('tableau_revision').delete().eq('id', id);

      // NOUVEAU : Recalcul global des stocks après suppression
      console.log('[v0] Appel du recalcul global des stocks après suppression');
      await recalculerTousLesStocks();

      onRefresh();
    } catch (e) {
      console.error('Erreur lors de la suppression :', e);
    }
  }

  // Calcule le degré exact (l'opacité ou l'intensité) par tranche de 5%
  const getStatusConfig = (percent: number) => {
    if (percent >= 0 && percent <= 25) {
      // Intervalle Rouge (0 à 25%) - 5 paliers
      let opacity = 'bg-red-500/20';
      let badge = 'bg-red-950/20 text-red-500 border-red-500/20';
      if (percent > 20) {
        opacity = 'bg-red-500';
        badge = 'bg-red-500/20 text-red-300 border-red-500';
      } else if (percent > 15) {
        opacity = 'bg-red-500/80';
        badge = 'bg-red-500/15 text-red-400 border-red-500/80';
      } else if (percent > 10) {
        opacity = 'bg-red-500/60';
        badge = 'bg-red-500/10 text-red-400 border-red-500/60';
      } else if (percent > 5) {
        opacity = 'bg-red-500/40';
        badge = 'bg-red-500/5 text-red-400 border-red-500/40';
      }
      return { label: 'Critique', color: opacity, badgeStyle: badge };
    } else if (percent > 25 && percent <= 50) {
      // Intervalle Orange (26 à 50%) - 5 paliers
      let opacity = 'bg-orange-500/20';
      let badge = 'bg-orange-950/20 text-orange-500 border-orange-500/20';
      if (percent > 45) {
        opacity = 'bg-orange-500';
        badge = 'bg-orange-500/20 text-orange-300 border-orange-500';
      } else if (percent > 40) {
        opacity = 'bg-orange-500/80';
        badge = 'bg-orange-500/15 text-orange-400 border-orange-500/80';
      } else if (percent > 35) {
        opacity = 'bg-orange-500/60';
        badge = 'bg-orange-500/10 text-orange-400 border-orange-500/60';
      } else if (percent > 30) {
        opacity = 'bg-orange-500/40';
        badge = 'bg-orange-500/5 text-orange-400 border-orange-500/40';
      }
      return { label: 'Faible', color: opacity, badgeStyle: badge };
    } else if (percent > 50 && percent <= 75) {
      // Intervalle Bleu (51 à 75%) - 5 paliers
      let opacity = 'bg-blue-500/20';
      let badge = 'bg-blue-950/20 text-blue-500 border-blue-500/20';
      if (percent > 70) {
        opacity = 'bg-blue-500';
        badge = 'bg-blue-500/20 text-blue-300 border-blue-500';
      } else if (percent > 65) {
        opacity = 'bg-blue-500/80';
        badge = 'bg-blue-500/15 text-blue-400 border-blue-500/80';
      } else if (percent > 60) {
        opacity = 'bg-blue-500/60';
        badge = 'bg-blue-500/10 text-blue-400 border-blue-500/60';
      } else if (percent > 55) {
        opacity = 'bg-blue-500/40';
        badge = 'bg-blue-500/5 text-blue-400 border-blue-500/40';
      }
      return { label: 'Correct', color: opacity, badgeStyle: badge };
    } else {
      // Intervalle Vert (76 à 100%) - 5 paliers
      let opacity = 'bg-emerald-500/20';
      let badge = 'bg-emerald-950/20 text-emerald-500 border-emerald-500/20';
      if (percent > 95) {
        opacity = 'bg-emerald-500';
        badge = 'bg-emerald-500/20 text-emerald-300 border-emerald-500';
      } else if (percent > 90) {
        opacity = 'bg-emerald-500/80';
        badge = 'bg-emerald-500/15 text-emerald-400 border-emerald-500/80';
      } else if (percent > 85) {
        opacity = 'bg-emerald-500/60';
        badge = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/60';
      } else if (percent > 80) {
        opacity = 'bg-emerald-500/40';
        badge = 'bg-emerald-500/5 text-emerald-400 border-emerald-500/40';
      }
      return { label: 'Optimal', color: opacity, badgeStyle: badge };
    }
  };

  return (
    <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-slate-700 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-700">
        <h2 className="text-lg font-semibold text-white">
          Révisions Planifiées (Stocks en Cascade)
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          Stock projeté calculé depuis Supabase avec colonnes dynamiques
          qtt_stock_1 à qtt_stock_11.
        </p>
      </div>

      <div className="overflow-x-auto">
        {revisions.length === 0 ? (
          <div className="p-6 text-center text-slate-400 text-sm">
            Aucune révision planifiée. Stock initial intact.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-800/50">
                <th className="text-left px-6 py-3 font-semibold text-slate-300 uppercase tracking-wide text-xs">
                  Turbine
                </th>
                <th className="text-left px-6 py-3 font-semibold text-slate-300 uppercase tracking-wide text-xs">
                  Type
                </th>
                <th className="text-left px-6 py-3 font-semibold text-slate-300 uppercase tracking-wide text-xs">
                  Date Prévue
                </th>
                <th className="text-left px-6 py-3 font-semibold text-slate-300 uppercase tracking-wide text-xs">
                  Disponibilité Projetée
                </th>
                <th className="text-center px-6 py-3 font-semibold text-slate-300 uppercase tracking-wide text-xs">
                  Article Manquant
                </th>
                <th className="text-left px-6 py-3 font-semibold text-slate-300 uppercase tracking-wide text-xs">
                  Statut Logistique
                </th>
                <th className="text-center px-6 py-3 font-semibold text-slate-300 uppercase tracking-wide text-xs">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {revisions.map((revision) => {
                const percent = revision.pdrProgress?.percent || 0;
                const statusConfig = getStatusConfig(percent);

                return (
                  <tr
                    key={revision.id}
                    className="border-b border-slate-700/50 hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-6 py-4 text-white font-medium">
                      {revision.turbine}
                    </td>
                    <td className="px-6 py-4 text-slate-300">
                      {revision.type}
                    </td>
                    <td className="px-6 py-4 text-slate-400 text-xs">
                      {revision.date}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex-1 w-[150px] max-w-xs">
                          <Progress
                            value={percent}
                            className="h-2 rounded-full bg-slate-700"
                            indicatorClassName={`${statusConfig.color} transition-all duration-300`}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-300 min-w-[45px] text-right">
                          {percent}%
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-md ${
                          revision.articleManque > 0
                            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                            : 'bg-slate-700/40 text-slate-400'
                        }`}
                      >
                        {revision.articleManque}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <Badge
                        variant="outline"
                        className={`${statusConfig.badgeStyle} font-medium px-2.5 py-0.5 rounded-full transition-all duration-300`}
                      >
                        {statusConfig.label}
                      </Badge>
                    </td>
                    <td className="px-6 py-4 text-center">
                      <button
                        onClick={() => handleDeleteRevision(revision.id)}
                        className="text-xs font-semibold text-red-400 hover:text-red-300 hover:underline transition-colors"
                      >
                        Supprimer
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </Card>
  );
}
