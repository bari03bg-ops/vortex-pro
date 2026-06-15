'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Users,
  Clock,
  ArrowLeft,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { supabase } from '@/app/lib/supabase';

// ─── INTERFACES ───────────────────────────────────────────────────────────────

interface Revision {
  id: number;
  turbine: string;
  type: string;
  date_prevue: string;
}

interface Tache {
  id: string;
  'N°': number;
  Actif: any;
  'Mode Tâche': any;
  Nom: string;
  Durée: string;
  Début: string;
  Fin: string;
  Prédécesseurs: string;
  'Niveau hiérarchique': number;
  Remarques: string;
  project_id: string;
}

interface Affectation {
  id: string;
  'Nom de la tâche': string;
  'Nom de la ressource': string;
  '% travail achevé': number;
  Travail: string;
  Capacité: string;
  project_id: string;
}

interface Predecesseur {
  id: string;
  'ID Tâche': number;
  'ID Prédécesseur': number;
  'Type de liaison': string;
  Décalage: number;
  project_id: string;
}

interface TacheEnrichie extends Tache {
  phase: string;
  phaseColor: string;
  startDay: number;
  durationDays: number;
  ressources: Affectation[];
  isSummary: boolean;
}

// ─── UTILITAIRES ──────────────────────────────────────────────────────────────

const LEVEL_COLORS: Record<number, { bg: string; bar: string; light: string }> =
  {
    1: {
      bg: 'bg-red-500',
      bar: '#ef4444',
      light: 'bg-red-500/20 border-red-500/40',
    },
    2: {
      bg: 'bg-orange-500',
      bar: '#f97316',
      light: 'bg-orange-500/20 border-orange-500/40',
    },
    3: {
      bg: 'bg-yellow-400',
      bar: '#facc15',
      light: 'bg-yellow-400/20 border-yellow-400/40',
    },
    4: {
      bg: 'bg-blue-500',
      bar: '#3b82f6',
      light: 'bg-blue-500/20 border-blue-500/40',
    },
    5: {
      bg: 'bg-green-500',
      bar: '#22c55e',
      light: 'bg-green-500/20 border-green-500/40',
    },
    6: {
      bg: 'bg-violet-500',
      bar: '#8b5cf6',
      light: 'bg-violet-500/20 border-violet-500/40',
    },
  };
const DEFAULT_COLOR = {
  bg: 'bg-slate-500',
  bar: '#64748b',
  light: 'bg-slate-500/20 border-slate-500/40',
};

function parseDuration(duree: any): number {
  if (!duree) return 0;
  const str = String(duree).trim().toLowerCase();
  const jrsMatch = str.match(/([\d,\.]+)\s*(jrs?|j|jour)/i);
  if (jrsMatch) return parseFloat(jrsMatch[1].replace(',', '.'));
  const hMatch = str.match(/([\d,\.]+)\s*h/i);
  if (hMatch) return parseFloat(hMatch[1].replace(',', '.')) / 10;
  const num = parseFloat(str.replace(',', '.'));
  return isNaN(num) ? 0 : num;
}

function durationToHours(duree: any): string {
  const days = parseDuration(duree);
  const totalHours = days * 10;
  const h = Math.floor(totalHours);
  const min = Math.round((totalHours - h) * 60);
  if (min === 0) return `${h}h`;
  return `${h}h${min}min`;
}

function formatDuration(duree: any): string {
  const days = parseDuration(duree);
  const totalHours = days * 10;

  if (totalHours < 10) {
    return `${Math.round(totalHours * 10) / 10}h`;
  }

  const fullDays = Math.floor(totalHours / 10);
  const remainHours = Math.round((totalHours % 10) * 10) / 10;

  if (remainHours === 0) return `${fullDays} jrs`;
  return `${fullDays} jrs & ${remainHours}h`;
}

function parsePersonnel(capacite: any): number {
  if (!capacite) return 1;
  const str = String(capacite).trim().replace('%', '');
  const val = parseFloat(str.replace(',', '.'));
  if (isNaN(val) || val <= 100) return 1;
  return Math.round(val / 100);
}

function dateToRelativeDay(
  dateStr: string,
  projectOriginalStart: Date
): number {
  if (!dateStr) return 0;
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 0;
    const diff =
      (d.getTime() - projectOriginalStart.getTime()) / (1000 * 60 * 60 * 24);
    return Math.max(0, diff);
  } catch {
    return 0;
  }
}

// ─── CONSTRUCTION DE LA HIÉRARCHIE DES PHASES ────────────────────────────────

function buildPhasedTasks(
  taches: Tache[],
  affectations: Affectation[],
  dateRevision: string
): TacheEnrichie[] {
  const sorted = [...taches].sort((a, b) => (a['N°'] || 0) - (b['N°'] || 0));

  // Trouver la date de début originale du projet (minimum de toutes les dates Début)
  const validDates = sorted
    .map((t) => {
      try {
        const d = new Date(t['Début']);
        return isNaN(d.getTime()) ? null : d;
      } catch {
        return null;
      }
    })
    .filter((d) => d !== null) as Date[];

  const projectOriginalStart =
    validDates.length > 0
      ? new Date(Math.min(...validDates.map((d) => d.getTime())))
      : new Date();

  let phaseIndex = -1;
  let currentPhase = 'Général';
  const phaseMap: { [taskNum: number]: { phase: string; colorIdx: number } } =
    {};
  const levelStack: { level: number; phase: string; colorIdx: number }[] = [];

  sorted.forEach((t) => {
    const level = t['Niveau hiérarchique'] || 1;

    if (level <= 2) {
      phaseIndex = (phaseIndex + 1) % 6;
      currentPhase = t.Nom;
      levelStack.length = 0;
      levelStack.push({ level, phase: currentPhase, colorIdx: phaseIndex });
    } else {
      while (
        levelStack.length > 0 &&
        levelStack[levelStack.length - 1].level >= level
      ) {
        levelStack.pop();
      }
      if (levelStack.length > 0) {
        currentPhase = levelStack[levelStack.length - 1].phase;
        phaseIndex = levelStack[levelStack.length - 1].colorIdx;
      }
      levelStack.push({ level, phase: currentPhase, colorIdx: phaseIndex });
    }

    phaseMap[t['N°']] = { phase: currentPhase, colorIdx: phaseIndex };
  });

  return sorted.map((t) => {
    const phaseInfo = phaseMap[t['N°']] || { phase: 'Général', colorIdx: 0 };
    const level = t['Niveau hiérarchique'] || 1;
    const color = LEVEL_COLORS[level] ?? DEFAULT_COLOR;

    const startDay = dateToRelativeDay(t['Début'], projectOriginalStart);
    const durationDays = parseDuration(t['Durée']);

    // Trouver toutes les positions de cette tâche dans la liste triée
    const taskIdx = sorted.indexOf(t);
    const nomCible = t.Nom?.trim();

    // Collecter les indices consécutifs (±10 lignes max, sans casser la série)
    const indicesConsecutifs: number[] = [taskIdx];
    // vers le haut
    for (let i = taskIdx - 1; i >= Math.max(0, taskIdx - 10); i--) {
      if (sorted[i].Nom?.trim() === nomCible) indicesConsecutifs.push(i);
      else break;
    }
    // vers le bas
    for (
      let i = taskIdx + 1;
      i <= Math.min(sorted.length - 1, taskIdx + 10);
      i++
    ) {
      if (sorted[i].Nom?.trim() === nomCible) indicesConsecutifs.push(i);
      else break;
    }

    // Récupérer uniquement les affectations liées à ce bloc consécutif
    // On se base sur le project_id et le nom, mais on déduplique par ressource
    // pour éviter les doublons du même bloc
    const ressourcesVues = new Set<string>();
    const taskRessources = affectations.filter((a) => {
      if (a['Nom de la tâche']?.trim() !== nomCible) return false;
      const resKey = a['Nom de la ressource']?.trim();
      if (ressourcesVues.has(resKey)) return false;
      ressourcesVues.add(resKey);
      return true;
    });

    const isSummary = (t['Niveau hiérarchique'] || 1) <= 2;

    return {
      ...t,
      phase: phaseInfo.phase,
      phaseColor: color.bar,
      startDay,
      durationDays,
      ressources: taskRessources,
      isSummary,
    };
  });
}

// ─── COMPOSANT PRINCIPAL ──────────────────────────────────────────────────────

export default function PlanningComponent({
  onBackToDashboard,
}: {
  onBackToDashboard: () => void;
}) {
  const [revisions, setRevisions] = useState<Revision[]>([]);
  const [loading, setLoading] = useState(true);
  const [matchedTemplates, setMatchedTemplates] = useState<{
    [key: number]: string | null;
  }>({});

  const [activeGanttId, setActiveGanttId] = useState<number | null>(null);
  const [activeDetailsId, setActiveDetailsId] = useState<number | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  const [tachesEnrichies, setTachesEnrichies] = useState<TacheEnrichie[]>([]);
  const [predecesseurs, setPredecesseurs] = useState<Predecesseur[]>([]);
  const [serviceStats, setServiceStats] = useState<
    { service: string; count: number; totalHours: number }[]
  >([]);

  const [tooltip, setTooltip] = useState<{
    visible: boolean;
    x: number;
    y: number;
    task: TacheEnrichie | null;
  }>({ visible: false, x: 0, y: 0, task: null });

  const ganttRef = useRef<HTMLDivElement>(null);

  // ── 1. Chargement révisions + correspondance templates ──────────────────────
  useEffect(() => {
    async function load() {
      try {
        setLoading(true);

        const { data: revisionsData, error: revError } = await supabase
          .from('tableau_revision')
          .select('*')
          .eq('effectue', 'false');

        if (revError) throw revError;

        const sorted = [...(revisionsData || [])].sort((a, b) => {
          if (!a.date_prevue) return 1;
          if (!b.date_prevue) return -1;
          return a.date_prevue.localeCompare(b.date_prevue);
        });

        setRevisions(sorted);

        const { data: templatesData, error: projError } = await supabase
          .from('projects')
          .select('id, name, turbine_model, revision_type')
          .eq('is_template', true);

        if (projError) throw projError;

        const matches: { [key: number]: string | null } = {};

        sorted.forEach((rev) => {
          const turbineSerie = rev.turbine
            ? rev.turbine.trim().toUpperCase().slice(-2)
            : '';
          const typeCible = rev.type ? rev.type.trim().toUpperCase() : '';

          const templateTrouve = templatesData?.find((t) => {
            const modelCol = t.turbine_model
              ? t.turbine_model.toUpperCase()
              : '';
            const typeCol = t.revision_type
              ? t.revision_type.toUpperCase()
              : '';
            return modelCol === turbineSerie && typeCol === typeCible;
          });

          matches[rev.id] = templateTrouve ? templateTrouve.id : null;
        });

        setMatchedTemplates(matches);
      } catch (err) {
        console.error('Erreur chargement planning :', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  // ── 2. Chargement données template ─────────────────────────────────────────
  const handleLoadTemplateData = async (
    revisionId: number,
    templateProjectId: string,
    mode: 'gantt' | 'details',
    dateRevision: string
  ) => {
    if (mode === 'gantt' && activeGanttId === revisionId) {
      setActiveGanttId(null);
      return;
    }
    if (mode === 'details' && activeDetailsId === revisionId) {
      setActiveDetailsId(null);
      return;
    }

    try {
      setLoadingDetails(true);

      const [
        { data: tachesData },
        { data: affectationsData },
        { data: predsData },
      ] = await Promise.all([
        supabase
          .from('Table_tâches')
          .select('*')
          .eq('project_id', templateProjectId),
        supabase
          .from('Table_affectation')
          .select('*')
          .eq('project_id', templateProjectId),
        supabase
          .from('Table_prédécesseurs')
          .select('*')
          .eq('project_id', templateProjectId),
      ]);

      const enrichies = buildPhasedTasks(
        tachesData || [],
        affectationsData || [],
        dateRevision
      );

      setTachesEnrichies(enrichies);
      setPredecesseurs(predsData || []);

      const statsMap: { [key: string]: { count: number; hours: number } } = {};
      (affectationsData || []).forEach((a) => {
        const res =
          a['Nom de la ressource']?.trim().toUpperCase() || 'NON ASSIGNÉ';
        if (!statsMap[res]) statsMap[res] = { count: 0, hours: 0 };
        statsMap[res].count += 1;
        const travailStr = String(a['Travail'] || '0');
        const hMatch = travailStr.match(/([\d,\.]+)\s*h/i);
        const h = hMatch ? parseFloat(hMatch[1].replace(',', '.')) : 0;
        statsMap[res].hours += h;
      });

      setServiceStats(
        Object.keys(statsMap).map((k) => ({
          service: k,
          count: statsMap[k].count,
          totalHours: Math.round(statsMap[k].hours),
        }))
      );

      if (mode === 'details') {
        setActiveDetailsId(revisionId);
        setActiveGanttId(null);
      } else {
        setActiveGanttId(revisionId);
        setActiveDetailsId(null);
      }
    } catch (err) {
      console.error('Erreur chargement template :', err);
    } finally {
      setLoadingDetails(false);
    }
  };

  // ── 3. Gantt : calcul de l'échelle temporelle ──────────────────────────────
  const totalDays =
    tachesEnrichies.length > 0
      ? Math.ceil(
          Math.max(...tachesEnrichies.map((t) => t.startDay + t.durationDays))
        ) + 2
      : 30;

  const ROW_H = 24;

  // ── RENDU ──────────────────────────────────────────────────────────────────
  return (
    <div className="w-full space-y-6 text-slate-100">
      {/* Entête */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-xl">
        <div className="flex items-center gap-4">
          <button
            onClick={onBackToDashboard}
            className="p-2.5 bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white rounded-xl border border-slate-700 transition-all"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <CalendarDays className="text-cyan-400 w-6 h-6" />
              <h1 className="text-2xl font-bold tracking-tight text-white">
                Plan de Charge & Arrêts
              </h1>
            </div>
            <p className="text-sm text-slate-400 mt-0.5">
              Chronogrammes reliés dynamiquement aux fichiers maîtres MS
              Project.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 bg-slate-950 px-4 py-2 rounded-xl border border-slate-800/80">
          <Layers className="text-cyan-400 w-4 h-4" />
          <span className="text-xs text-slate-400 font-medium">
            Liaison :{' '}
            <span className="text-cyan-400 font-mono font-bold">
              Analyse Hybride Cascade
            </span>
          </span>
        </div>
      </div>

      {/* Liste révisions */}
      <div className="bg-slate-900 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-500 animate-pulse font-medium">
            Recherche et couplage avec les templates maîtres...
          </div>
        ) : revisions.length === 0 ? (
          <div className="p-12 text-center text-slate-400 italic">
            Aucune révision planifiée détectée sur le Dashboard.
          </div>
        ) : (
          <div className="divide-y divide-slate-800/60">
            {revisions.map((rev) => {
              const templateId = matchedTemplates[rev.id];

              return (
                <div
                  key={rev.id}
                  className="p-6 transition-all hover:bg-slate-800/10"
                >
                  {/* Ligne identité + boutons */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                      <div className="bg-gradient-to-br from-slate-800 to-slate-950 border border-slate-700/60 rounded-xl px-4 py-2.5 shadow-sm min-w-[110px]">
                        <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-500">
                          Machine
                        </span>
                        <span className="text-base font-black text-white">
                          {rev.turbine}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-500">
                          Type d'Arrêt
                        </span>
                        <span className="text-sm font-bold text-cyan-400 font-mono bg-cyan-950/40 border border-cyan-900/40 px-2 py-0.5 rounded-md">
                          {rev.type}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider font-bold text-slate-500">
                          Date Prévue
                        </span>
                        <span className="text-xs font-semibold text-slate-300 font-mono">
                          {rev.date_prevue || 'Non définie'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end lg:self-center">
                      {templateId ? (
                        <>
                          <button
                            onClick={() =>
                              handleLoadTemplateData(
                                rev.id,
                                templateId,
                                'details',
                                rev.date_prevue
                              )
                            }
                            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                              activeDetailsId === rev.id
                                ? 'bg-cyan-500 text-slate-950 border-cyan-400 shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                            }`}
                          >
                            <Users size={14} />
                            Charge Services
                          </button>
                          <button
                            onClick={() =>
                              handleLoadTemplateData(
                                rev.id,
                                templateId,
                                'gantt',
                                rev.date_prevue
                              )
                            }
                            className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all ${
                              activeGanttId === rev.id
                                ? 'bg-blue-600 text-white border-blue-500 shadow-md'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
                            }`}
                          >
                            Diagramme de Gantt
                            {activeGanttId === rev.id ? (
                              <ChevronUp size={14} />
                            ) : (
                              <ChevronDown size={14} />
                            )}
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 text-xs font-semibold">
                          <AlertTriangle
                            size={14}
                            className="animate-pulse text-amber-500"
                          />
                          <span>
                            Merci d'insérer le template ({rev.turbine} -{' '}
                            {rev.type})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ── CHARGE SERVICES ── */}
                  {activeDetailsId === rev.id && (
                    <div className="mt-5 bg-slate-950 p-6 rounded-xl border border-slate-800/80 space-y-4">
                      <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
                        <Users className="text-cyan-400 w-4 h-4" />
                        <h3 className="text-sm font-bold text-slate-200">
                          Volume Horaire Estimé par Ressource
                        </h3>
                      </div>
                      {loadingDetails ? (
                        <div className="text-center text-xs text-slate-500 animate-pulse py-2">
                          Calcul des heures en cours...
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                          {serviceStats.map((stat, idx) => (
                            <div
                              key={idx}
                              className="flex items-center justify-between bg-slate-900/60 p-3 rounded-xl border border-slate-800"
                            >
                              <div className="min-w-0 flex-1 pr-2">
                                <span className="block text-[10px] text-slate-400 font-bold uppercase tracking-wider truncate">
                                  {stat.service}
                                </span>
                                <span className="text-[11px] text-slate-500 font-mono">
                                  {stat.count} affectations
                                </span>
                              </div>
                              <span className="text-xs font-black font-mono text-emerald-400 bg-emerald-950/50 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                                {stat.totalHours} H
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* ── DIAGRAMME DE GANTT ── */}
                  {activeGanttId === rev.id && (
                    <div className="mt-5 bg-slate-950 p-4 rounded-xl border border-slate-800/80 space-y-3 overflow-x-auto">
                      <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
                        <Clock className="text-blue-400 w-4 h-4" />
                        <h3 className="text-sm font-bold text-slate-200">
                          Diagramme de Gantt — Début calé sur {rev.date_prevue}
                        </h3>
                      </div>

                      {loadingDetails ? (
                        <div className="text-center text-xs text-slate-500 animate-pulse py-4">
                          Génération du diagramme...
                        </div>
                      ) : (
                        <div
                          ref={ganttRef}
                          className="relative"
                          style={{ minWidth: '900px' }}
                        >
                          {/* Légende des phases */}
                          <div className="flex flex-wrap gap-2 mb-3">
                            {Array.from(
                              new Set(
                                tachesEnrichies
                                  .filter((t) => t.isSummary)
                                  .map((t) => t.Nom)
                              )
                            ).map((phase, idx) => {
                              const color =
                                LEVEL_COLORS[(idx % 6) + 1] ?? DEFAULT_COLOR;
                              return (
                                <span
                                  key={phase}
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${color.light} text-white`}
                                >
                                  {phase}
                                </span>
                              );
                            })}
                          </div>

                          {/* En-tête jours */}
                          <div
                            className="grid mb-1"
                            style={{ gridTemplateColumns: '280px 1fr' }}
                          >
                            <div className="text-[10px] text-slate-500 font-bold uppercase">
                              Tâche
                            </div>
                            <div className="relative h-5 border-b border-slate-800">
                              {Array.from(
                                { length: Math.ceil(totalDays / 5) + 1 },
                                (_, i) => i * 5
                              ).map((day) => (
                                <span
                                  key={day}
                                  className="absolute text-[9px] text-slate-500 font-mono"
                                  style={{
                                    left: `${(day / totalDays) * 100}%`,
                                  }}
                                >
                                  J+{day}
                                </span>
                              ))}
                            </div>
                          </div>

                          {/* Zone Gantt avec SVG overlay */}
                          <div className="relative max-h-[500px] overflow-y-auto pr-1">
                            {/* SVG overlay pour les flèches prédécesseurs */}
                            <svg
                              className="absolute pointer-events-none z-10"
                              style={{
                                left: '280px',
                                top: 0,
                                width: 'calc(100% - 280px)',
                                height: `${tachesEnrichies.length * ROW_H}px`,
                                overflow: 'visible',
                              }}
                            >
                              <defs>
                                <marker
                                  id="arrow"
                                  markerWidth="6"
                                  markerHeight="6"
                                  refX="5"
                                  refY="3"
                                  orient="auto"
                                >
                                  <path d="M0,0 L0,6 L6,3 z" fill="#64748b" />
                                </marker>
                              </defs>
                              {predecesseurs.map((pred, pIdx) => {
                                const fromTask = tachesEnrichies.find(
                                  (t) => t['N°'] === pred['ID Prédécesseur']
                                );
                                const toTask = tachesEnrichies.find(
                                  (t) => t['N°'] === pred['ID Tâche']
                                );
                                if (!fromTask || !toTask) return null;

                                const fromIdx =
                                  tachesEnrichies.indexOf(fromTask);
                                const toIdx = tachesEnrichies.indexOf(toTask);
                                const type = pred['Type de liaison'] || 'FS';

                                const x1Pct =
                                  type === 'FS' || type === 'SF'
                                    ? ((fromTask.startDay +
                                        fromTask.durationDays) /
                                        totalDays) *
                                      100
                                    : (fromTask.startDay / totalDays) * 100;

                                const x2Pct =
                                  type === 'FS' || type === 'SS'
                                    ? (toTask.startDay / totalDays) * 100
                                    : ((toTask.startDay + toTask.durationDays) /
                                        totalDays) *
                                      100;

                                const y1 = fromIdx * ROW_H + ROW_H / 2;
                                const y2 = toIdx * ROW_H + ROW_H / 2;
                                const midY = (y1 + y2) / 2;

                                return (
                                  <g key={pIdx}>
                                    <path
                                      d={`M ${x1Pct}% ${y1} L ${x1Pct}% ${midY} L ${x2Pct}% ${midY} L ${x2Pct}% ${y2}`}
                                      fill="none"
                                      stroke="#64748b"
                                      strokeWidth="1"
                                      strokeDasharray="3,2"
                                      markerEnd="url(#arrow)"
                                    />
                                    <text
                                      x={`${(x1Pct + x2Pct) / 2}%`}
                                      y={midY - 2}
                                      fontSize="7"
                                      fill="#94a3b8"
                                      textAnchor="middle"
                                    >
                                      {type}
                                      {pred['Décalage']
                                        ? ` +${pred['Décalage']}h`
                                        : ''}
                                    </text>
                                  </g>
                                );
                              })}
                            </svg>

                            {/* Lignes tâches */}
                            {tachesEnrichies.map((task, idx) => {
                              const leftPct = (task.startDay / totalDays) * 100;
                              const widthPct = Math.max(
                                0.5,
                                (task.durationDays / totalDays) * 100
                              );

                              return (
                                <div
                                  key={task.id || idx}
                                  className={`grid items-center gap-2 rounded transition-colors hover:bg-slate-900/40 ${
                                    task.isSummary
                                      ? 'bg-slate-900/30 border-l-2 border-slate-600'
                                      : ''
                                  }`}
                                  style={{
                                    gridTemplateColumns: '280px 1fr',
                                    height: `${ROW_H}px`,
                                  }}
                                >
                                  {/* Nom tâche */}
                                  <div
                                    className="min-w-0 truncate"
                                    style={{
                                      paddingLeft: `${
                                        ((task['Niveau hiérarchique'] || 1) -
                                          1) *
                                        10
                                      }px`,
                                    }}
                                  >
                                    <span
                                      className={`text-xs truncate ${
                                        task.isSummary
                                          ? 'font-bold text-white'
                                          : 'text-slate-300'
                                      }`}
                                      title={task.Nom}
                                    >
                                      {task.Nom}
                                    </span>
                                    {!task.isSummary && (
                                      <span className="block text-[9px] text-slate-500 font-mono">
                                        {formatDuration(task['Durée'])}
                                      </span>
                                    )}
                                  </div>

                                  {/* Barre Gantt */}
                                  <div className="relative h-5 bg-slate-900/60 rounded border border-slate-800 flex items-center">
                                    <div
                                      className="absolute h-3 rounded cursor-pointer transition-opacity hover:opacity-80"
                                      style={{
                                        left: `${leftPct}%`,
                                        width: `${widthPct}%`,
                                        backgroundColor: task.phaseColor,
                                        opacity: task.isSummary ? 0.4 : 0.85,
                                      }}
                                      onMouseEnter={(e) => {
                                        if (!task.isSummary) {
                                          setTooltip({
                                            visible: true,
                                            x: e.clientX,
                                            y: e.clientY,
                                            task,
                                          });
                                        }
                                      }}
                                      onMouseMove={(e) => {
                                        if (tooltip.visible) {
                                          setTooltip((prev) => ({
                                            ...prev,
                                            x: e.clientX,
                                            y: e.clientY,
                                          }));
                                        }
                                      }}
                                      onMouseLeave={() =>
                                        setTooltip({
                                          visible: false,
                                          x: 0,
                                          y: 0,
                                          task: null,
                                        })
                                      }
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Tooltip ressources */}
      {tooltip.visible && tooltip.task && (
        <div
          className="fixed z-50 bg-slate-800 border border-slate-600 rounded-xl p-3 shadow-2xl text-xs pointer-events-none"
          style={{
            left: tooltip.x + 14,
            top: tooltip.y - 10,
            maxWidth: '260px',
          }}
        >
          <p className="font-bold text-white mb-1 truncate">
            {tooltip.task.Nom}
          </p>
          <p className="text-slate-400 mb-1">
            Phase : <span className="text-cyan-400">{tooltip.task.phase}</span>
          </p>
          <p className="text-slate-400 mb-2">
            Durée :{' '}
            <span className="text-emerald-400">
              {formatDuration(tooltip.task['Durée'])}
            </span>
          </p>

          {tooltip.task.ressources.length > 0 ? (
            <>
              <p className="text-slate-500 uppercase text-[9px] font-bold mb-1">
                Ressources affectées
              </p>
              {tooltip.task.ressources.map((r, i) => (
                <div
                  key={i}
                  className="flex justify-between items-center py-0.5 border-t border-slate-700"
                >
                  <span className="text-slate-300 truncate">
                    {r['Nom de la ressource']}
                  </span>
                  <span className="text-emerald-400 font-mono ml-2">
                    {parsePersonnel(r['Capacité'])}P - {r['Travail'] || '—'}
                  </span>
                </div>
              ))}
            </>
          ) : (
            <p className="text-slate-500 italic">Aucune ressource affectée</p>
          )}
        </div>
      )}
    </div>
  );
}
