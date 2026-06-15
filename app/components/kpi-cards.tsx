'use client';

import { useEffect, useState } from 'react';
import { Card } from './ui/card';
import { CheckCircle2, AlertTriangle, TrendingUp } from 'lucide-react';
import { supabase } from '../lib/supabase';

interface KPICardsProps {
  revisions: any[];
}

interface KPIMetric {
  label: string;
  value: string | number;
  unit?: string;
  icon: React.ReactNode;
  trend?: string | React.ReactNode;
  status?: 'good' | 'warning' | 'critical';
  isCustomAlert?: boolean;
  customData?: {
    articlesNonDispo: number;
    totalQttManquante: number;
  };
}

export function KPICards({ revisions }: KPICardsProps) {
  // États pour charger dynamiquement les révisions terminées depuis la BDD
  const [revisionsEffectuees, setRevisionsEffectuees] = useState<number>(0);
  const [loadingEffectuees, setLoadingEffectuees] = useState<boolean>(true);

  useEffect(() => {
    async function countDoneRevisions() {
      try {
        const { count, error } = await supabase
          .from('tableau_revision')
          .select('*', { count: 'exact', head: true })
          .eq('effectue', true);

        if (error) throw error;
        setRevisionsEffectuees(count || 0);
      } catch (err) {
        console.error(
          'Erreur lors du comptage des révisions effectuées :',
          err
        );
      } finally {
        setLoadingEffectuees(false);
      }
    }
    countDoneRevisions();
  }, []);

  // 1. Compter les révisions À VENIR (présentes dans la liste locale)
  const revisionsAVenir = revisions.length;

  // 2. Extraire les métriques de stock depuis les données du Dashboard parent
  let sommePourcentagesRevisions = 0;
  let compteurArticlesManquantsGlobal = 0;
  let sommeQuantiteManquanteGlobale = 0;

  revisions.forEach((rev) => {
    // Accumulation du pourcentage de dispo calculé en cascade
    sommePourcentagesRevisions += rev.pdrProgress?.percent ?? 100;

    // Accumulation des manques réels calculés
    if (rev.articles_manquants && Array.isArray(rev.articles_manquants)) {
      compteurArticlesManquantsGlobal += rev.articleManque || 0;
      rev.articles_manquants.forEach((art: any) => {
        sommeQuantiteManquanteGlobale += art.quantite_manquante || 0;
      });
    }
  });

  // 3. Calcul des moyennes finales
  const moyenneDisponibilite =
    revisionsAVenir > 0
      ? Math.round((sommePourcentagesRevisions / revisionsAVenir) * 10) / 10
      : 100;

  const tauxManque = Math.round((100 - moyenneDisponibilite) * 10) / 10;

  // 4. Détermination dynamique des statuts visuels
  let dispoStatus: 'good' | 'warning' | 'critical' = 'good';
  if (moyenneDisponibilite < 80) dispoStatus = 'critical';
  else if (moyenneDisponibilite < 95) dispoStatus = 'warning';

  let stockStatus: 'good' | 'warning' | 'critical' = 'good';
  if (compteurArticlesManquantsGlobal > 5 || sommeQuantiteManquanteGlobale > 20)
    stockStatus = 'critical';
  else if (compteurArticlesManquantsGlobal > 0) stockStatus = 'warning';

  const metrics: KPIMetric[] = [
    {
      label: 'Révisions Effectuées',
      value: loadingEffectuees ? '...' : revisionsEffectuees,
      icon: <CheckCircle2 className="w-6 h-6 text-emerald-400" />,
      trend: `Il y a ${revisionsAVenir} révisions en cours / à venir`,
      status: 'good',
    },
    {
      label: 'Taux de Disponibilité Global',
      value: moyenneDisponibilite,
      unit: '%',
      icon: <TrendingUp className="w-6 h-6 text-cyan-400" />,
      trend: `Manque projeté de ${tauxManque}% sur les révisions programmées`,
      status: dispoStatus,
    },
    {
      label: 'Alertes Stock Critique',
      value:
        compteurArticlesManquantsGlobal + sommeQuantiteManquanteGlobale > 0
          ? 'Alerte'
          : '0',
      icon: <AlertTriangle className="w-6 h-6 text-orange-400" />,
      status: stockStatus,
      isCustomAlert: true,
      customData: {
        articlesNonDispo: compteurArticlesManquantsGlobal,
        totalQttManquante: sommeQuantiteManquanteGlobale,
      },
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {metrics.map((metric) => (
        <Card
          key={metric.label}
          className="bg-gradient-to-br from-slate-800 to-slate-900 border-slate-700 p-6 hover:border-cyan-500/50 transition-colors duration-200"
        >
          <div className="flex items-start justify-between mb-4">
            <div className="p-2 rounded-lg bg-slate-700/50">{metric.icon}</div>
            <div
              className={`text-xs font-semibold px-2 py-1 rounded-full ${
                metric.status === 'good'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : metric.status === 'warning'
                  ? 'bg-orange-500/20 text-orange-300'
                  : 'bg-red-500/20 text-red-300'
              }`}
            >
              {metric.status === 'good'
                ? 'Bon'
                : metric.status === 'warning'
                ? 'Alerte'
                : 'Critique'}
            </div>
          </div>

          {metric.isCustomAlert ? (
            <div className="mb-2 flex-1">
              <p className="text-slate-400 text-xs uppercase tracking-wide font-semibold mb-3">
                {metric.label}
              </p>
              <div className="space-y-2 mt-2">
                <div className="flex justify-between items-center bg-slate-900/40 p-2 rounded border border-slate-700/30">
                  <span className="text-slate-400 text-xs font-medium">
                    Articles en pénurie future :
                  </span>
                  <span
                    className={`text-sm font-bold ${
                      metric.customData!.articlesNonDispo > 0
                        ? 'text-orange-400'
                        : 'text-white'
                    }`}
                  >
                    {metric.customData!.articlesNonDispo}
                  </span>
                </div>
                <div className="flex justify-between items-center bg-slate-900/40 p-2 rounded border border-slate-700/30">
                  <span className="text-slate-400 text-xs font-medium">
                    Total Quantités Manquantes :
                  </span>
                  <span
                    className={`text-sm font-bold ${
                      metric.customData!.totalQttManquante > 0
                        ? 'text-red-400'
                        : 'text-white'
                    }`}
                  >
                    {metric.customData!.totalQttManquante}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="mb-2">
              <p className="text-slate-400 text-xs uppercase tracking-wide font-semibold">
                {metric.label}
              </p>
              <div className="flex items-baseline gap-1 mt-2">
                <span className="text-3xl font-bold text-white">
                  {metric.value}
                </span>
                {metric.unit && (
                  <span className="text-lg text-slate-400 font-semibold">
                    {metric.unit}
                  </span>
                )}
              </div>
            </div>
          )}

          {metric.trend && !metric.isCustomAlert && (
            <p className="text-xs text-slate-400 mt-3">{metric.trend}</p>
          )}
        </Card>
      ))}
    </div>
  );
}
