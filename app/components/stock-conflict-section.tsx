'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  FileText,
  X,
} from 'lucide-react';
import { Badge } from '../components/ui/badge';
import { Card } from '../components/ui/card';

// --- TYPAGES COMPATIBLES REV 3 ---

export interface ArticleManquantLigne {
  code_gse: string;
  quantite_manquante: number;
}

export interface VisionRevisionLocale {
  id: string | number;
  turbine: string;
  type: string;
  date: string;
  date_prevue?: string;
  logisticsStatus: 'penurie' | 'faible' | 'correct' | 'optimal';
  articleManque: number;
  pdrProgress: { percent: number };
  articles_manquants?: ArticleManquantLigne[];
}

export interface ItemCatalogueGeneral {
  code_gse: string;
  code_np: string;
  description: string;
}

interface StockConflictSectionProps {
  revisions: VisionRevisionLocale[];
  catalogue: ItemCatalogueGeneral[];
}

// --- FONCTIONS DE CALCUL DES DATES ---

const subWeeks = (dateString: string, weeks: number): string => {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return 'Date non définie';
  date.setDate(date.getDate() - weeks * 7);
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

const formatLongDate = (dateString: string): string => {
  const date = new Date(dateString);
  if (isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
};

export function StockConflictSection({
  revisions = [],
  catalogue = [],
}: StockConflictSectionProps) {
  const [expandedRevisions, setExpandedRevisions] = useState<
    Record<string, boolean>
  >({});
  const [isReportOpen, setIsReportOpen] = useState(false);

  // Indexation du catalogue O(1)
  const catalogueMap = React.useMemo(() => {
    const map: Record<string, ItemCatalogueGeneral> = {};
    catalogue.forEach((item) => {
      if (item.code_gse) map[String(item.code_gse).trim().toUpperCase()] = item;
    });
    return map;
  }, [catalogue]);

  const toggleRevision = (id: string | number) => {
    setExpandedRevisions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const getArticleDetails = (
    codeGse: string,
    qttManquante: number,
    dateRevision: string
  ) => {
    const catalogItem = catalogueMap[String(codeGse).trim().toUpperCase()] || {
      code_np: 'N/A',
      description: 'Non trouvé dans le catalogue général',
    };
    return {
      codeGse,
      codeNp: catalogItem.code_np,
      description: catalogItem.description,
      quantiteManquante: qttManquante,
      disponibilite: subWeeks(dateRevision, 2),
      deadlineRda: subWeeks(dateRevision, 15),
      rawTime: new Date(dateRevision).getTime() - 2 * 7 * 24 * 60 * 60 * 1000,
    };
  };

  // Rapport global cumulé
  const globalReportData = React.useMemo(() => {
    const consolidated: Record<string, any> = {};
    revisions.forEach((rev) => {
      const dateRef = rev.date_prevue || rev.date;
      const articles = rev.articles_manquants || [];
      articles.forEach((art) => {
        const details = getArticleDetails(
          art.code_gse,
          art.quantite_manquante,
          dateRef
        );
        if (!consolidated[art.code_gse]) {
          consolidated[art.code_gse] = { ...details };
        } else {
          consolidated[art.code_gse].quantiteManquante +=
            art.quantite_manquante;
          if (details.rawTime < consolidated[art.code_gse].rawTime) {
            consolidated[art.code_gse].disponibilite = details.disponibilite;
            consolidated[art.code_gse].deadlineRda = details.deadlineRda;
            consolidated[art.code_gse].rawTime = details.rawTime;
          }
        }
      });
    });
    return Object.values(consolidated);
  }, [revisions, catalogueMap]);

  // Filtrer uniquement les révisions avec articles manquants
  const revisionsAvecConflits = revisions.filter(
    (r) => r.articles_manquants && r.articles_manquants.length > 0
  );

  return (
    <Card className="bg-gradient-to-br from-slate-800 to-slate-900 border-slate-700 overflow-hidden text-slate-100 shadow-xl mt-6">
      {/* ENTÊTE */}
      <div className="px-6 py-5 border-b border-slate-700 bg-gradient-to-r from-red-500/10 to-orange-500/10 border-b-red-500/30">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 bg-red-500/20 rounded-lg mt-0.5">
              <AlertTriangle className="w-5 h-5 text-red-400" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Analyse des Conflits Stock
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Détection et planification des besoins matériels calculés en
                mémoire locale.
              </p>
            </div>
          </div>
          <button
            onClick={() => setIsReportOpen(true)}
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold px-4 py-2.5 rounded-lg transition-all shadow-md shadow-blue-900/20 self-end sm:self-center"
          >
            <FileText className="w-4 h-4" />
            Fenêtre de Rapport
          </button>
        </div>
      </div>

      {/* TABLEAU */}
      <div className="overflow-x-auto">
        {revisionsAvecConflits.length === 0 ? (
          <div className="p-6 text-center text-slate-400 text-sm">
            Aucun conflit de stock détecté.
          </div>
        ) : (
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-700 bg-slate-800/70 text-slate-300 font-semibold uppercase tracking-wider text-xs">
                <th className="px-6 py-4">Turbine</th>
                <th className="px-6 py-4">Type</th>
                <th className="px-6 py-4">Date Prévue</th>
                <th className="px-6 py-4">Article Manquant</th>
                <th className="px-6 py-4 text-center">Qtt Manquante</th>
                <th className="px-6 py-4 text-right">Détails</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-700/50">
              {revisionsAvecConflits.map((revision) => {
                const isExpanded = !!expandedRevisions[revision.id];
                const articles = revision.articles_manquants || [];
                const dateRef = revision.date_prevue || revision.date;
                const totalQttManquante = articles.reduce(
                  (sum, item) => sum + item.quantite_manquante,
                  0
                );

                return (
                  <React.Fragment key={revision.id}>
                    <tr
                      className={`hover:bg-slate-800/40 transition-colors ${
                        isExpanded ? 'bg-slate-800/30' : ''
                      }`}
                    >
                      <td className="px-6 py-4 text-white font-medium">
                        {revision.turbine}
                      </td>
                      <td className="px-6 py-4 text-slate-300">
                        {revision.type}
                      </td>
                      <td className="px-6 py-4 text-slate-400">
                        {formatLongDate(dateRef)}
                      </td>
                      <td className="px-6 py-4">
                        <Badge className="bg-amber-500/10 text-amber-300 border border-amber-500/20">
                          {articles.length} article(s) manquant(s)
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <Badge className="bg-red-500/20 text-red-200 border border-red-500/30 font-bold px-2.5 py-0.5">
                          {totalQttManquante}
                        </Badge>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          onClick={() => toggleRevision(revision.id)}
                          className="p-1.5 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white transition-all inline-flex items-center"
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-5 h-5" />
                          ) : (
                            <ChevronDown className="w-5 h-5" />
                          )}
                        </button>
                      </td>
                    </tr>

                    {/* ACCORDÉON DÉTAILLÉ */}
                    {isExpanded && (
                      <tr>
                        <td
                          colSpan={6}
                          className="bg-slate-900/60 p-0 border-b border-slate-700"
                        >
                          <div className="px-8 py-4 overflow-x-auto">
                            <table className="w-full text-xs text-left border border-slate-700 rounded-lg overflow-hidden">
                              <thead>
                                <tr className="bg-slate-800 text-slate-400 border-b border-slate-700 font-medium">
                                  <th className="px-4 py-2.5">Code GSE</th>
                                  <th className="px-4 py-2.5">Code NP</th>
                                  <th className="px-4 py-2.5">Description</th>
                                  <th className="px-4 py-2.5 text-center">
                                    Qtt manquante
                                  </th>
                                  <th className="px-4 py-2.5">Disponibilité</th>
                                  <th className="px-4 py-2.5">Deadline RDA</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-800">
                                {articles.map((art) => {
                                  const detail = getArticleDetails(
                                    art.code_gse,
                                    art.quantite_manquante,
                                    dateRef
                                  );
                                  return (
                                    <tr
                                      key={art.code_gse}
                                      className="hover:bg-slate-800/30"
                                    >
                                      <td className="px-4 py-3 font-mono font-semibold text-blue-400">
                                        {detail.codeGse}
                                      </td>
                                      <td className="px-4 py-3 font-mono text-slate-300">
                                        {detail.codeNp}
                                      </td>
                                      <td className="px-4 py-3 text-slate-300">
                                        {detail.description}
                                      </td>
                                      <td className="px-4 py-3 text-center text-red-400 font-bold">
                                        {detail.quantiteManquante}
                                      </td>
                                      <td className="px-4 py-3 text-amber-400">
                                        {detail.disponibilite}
                                      </td>
                                      <td className="px-4 py-3 text-purple-400 font-medium">
                                        {detail.deadlineRda}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* MODALE RAPPORT GLOBAL */}
      {isReportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="bg-slate-800 border border-slate-700 w-full max-w-5xl rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="px-6 py-4 bg-slate-800 border-b border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-blue-400" />
                <h3 className="text-lg font-bold text-white">
                  Rapport Global Cumulé des Articles Manquants
                </h3>
              </div>
              <button
                onClick={() => setIsReportOpen(false)}
                className="p-1.5 bg-slate-700/50 hover:bg-slate-700 rounded-lg text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto">
              <div className="border border-slate-700 rounded-lg overflow-hidden">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="bg-slate-700/60 text-slate-300 font-semibold uppercase text-xs tracking-wider">
                      <th className="px-6 py-3">Code GSE</th>
                      <th className="px-6 py-3">Code NP</th>
                      <th className="px-6 py-3">Description</th>
                      <th className="px-6 py-3 text-center">
                        Qtt manquante (Total)
                      </th>
                      <th className="px-6 py-3">Disponibilité (Plus proche)</th>
                      <th className="px-6 py-3">Deadline RDA (Plus proche)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-700 bg-slate-800/40">
                    {globalReportData.map((item: any) => (
                      <tr key={item.codeGse} className="hover:bg-slate-700/30">
                        <td className="px-6 py-4 font-mono font-bold text-blue-400">
                          {item.codeGse}
                        </td>
                        <td className="px-6 py-4 font-mono text-slate-300">
                          {item.codeNp}
                        </td>
                        <td className="px-6 py-4 text-slate-300">
                          {item.description}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <Badge className="bg-red-500/20 text-red-300 border border-red-500/40 font-bold px-2.5 py-0.5">
                            {item.quantiteManquante}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 text-amber-400 font-medium">
                          {item.disponibilite}
                        </td>
                        <td className="px-6 py-4 text-purple-400 font-semibold">
                          {item.deadlineRda}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
