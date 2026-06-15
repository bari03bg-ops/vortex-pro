'use client';

import { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select';
import { Loader2 } from 'lucide-react';

interface PlanRevisionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefresh?: () => void;
}

const mockTurbines = [
  { id: '1', name: '380KT', location: 'BRN', series: 'KT' },
  { id: '2', name: '360MT', location: 'ROD', series: 'MT' },
  { id: '3', name: '390KT', location: 'BRN', series: 'KT' },
  { id: '4', name: '370MT', location: 'ROD', series: 'MT' },
];

const mockRevisionTypes = [
  {
    id: '1',
    code: 'MI',
    description: 'Majeure Inspection',
    duration: 30,
    allowedSeries: ['KT', 'MT'],
  },
  {
    id: '2',
    code: 'HGPI',
    description: 'Hot Gas Path Inspection',
    duration: 12,
    allowedSeries: ['KT'],
  },
  {
    id: '3',
    code: 'CI',
    description: 'Combustion Inspection',
    duration: 5,
    allowedSeries: ['KT'],
  },
  {
    id: '4',
    code: 'LTPI',
    description: 'Liner and Transition Piece Inspection',
    duration: 10,
    allowedSeries: ['MT'],
  },
];

export function PlanRevisionModal({
  isOpen,
  onClose,
  onRefresh,
}: PlanRevisionModalProps) {
  const [selectedTurbine, setSelectedTurbine] = useState<string>('');
  const [selectedType, setSelectedType] = useState<string>('');
  const [stopDate, setStopDate] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // ✅ NOUVEAU : état de vérification du stock
  const [isCheckingStock, setIsCheckingStock] = useState(false);
  const [stockEnCours, setStockEnCours] = useState(false);

  const selectedTurbineObj = mockTurbines.find((t) => t.id === selectedTurbine);
  const availableRevisionTypes = mockRevisionTypes.filter((type) => {
    if (!selectedTurbineObj) return false;
    return type.allowedSeries.includes(selectedTurbineObj.series);
  });
  const selectedTypeObj = availableRevisionTypes.find(
    (t) => t.id === selectedType
  );

  // ✅ NOUVEAU : vérification dès l'ouverture du modal
  useEffect(() => {
    if (!isOpen) return;

    async function verifierStockPret() {
      setIsCheckingStock(true);
      try {
        // Récupérer le nombre de révisions en cours
        const { data: revisions } = await supabase
          .from('tableau_revision')
          .select('id')
          .eq('effectue', false)
          .order('date_prevue', { ascending: true });

        const nombreRevisions = revisions?.length || 0;

        if (nombreRevisions === 0) {
          // Pas de révision → stock toujours prêt
          setStockEnCours(false);
          return;
        }

        // La dernière colonne attendue est qtt_stock_(nombreRevisions + 1)
        const derniereColonne = `qtt_stock_${nombreRevisions + 1}`;

        // Vérifier s'il existe des lignes où cette colonne est encore NULL
        const { data: lignesNonPrêtes } = await supabase
          .from('situation_article_1')
          .select('code_gse')
          .is(derniereColonne, null)
          .limit(1);

        // Si au moins une ligne est NULL → stock encore en cours
        setStockEnCours(lignesNonPrêtes !== null && lignesNonPrêtes.length > 0);
      } catch (err) {
        console.error('Erreur vérification stock :', err);
        setStockEnCours(false);
      } finally {
        setIsCheckingStock(false);
      }
    }

    verifierStockPret();

    // Polling toutes les 3 secondes tant que le modal est ouvert
    const interval = setInterval(verifierStockPret, 10000);
    return () => clearInterval(interval);
  }, [isOpen]);

  const handleTurbineChange = (turbineId: string) => {
    setSelectedTurbine(turbineId);
    setSelectedType('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    if (!selectedTurbineObj || !selectedTypeObj) {
      setErrorMessage('Veuillez sélectionner une turbine et un type valides.');
      setIsSubmitting(false);
      return;
    }

    try {
      const { data: maxIdData, error: maxIdError } = await supabase
        .from('tableau_revision')
        .select('id')
        .order('id', { ascending: false })
        .limit(1);
      if (maxIdError) throw maxIdError;

      let prochaineId =
        maxIdData && maxIdData.length > 0 ? Number(maxIdData[0].id) + 1 : 1;

      const { data: catalogueData, error: catalogueError } = await supabase
        .from('pdr_catalogue_general')
        .select('code_gse, code_np, description, qtt')
        .eq('model', selectedTurbineObj.series)
        .eq('type_revision', selectedTypeObj.code);
      if (catalogueError) throw catalogueError;

      if (!catalogueData || catalogueData.length === 0) {
        throw new Error(
          'Aucun PDR trouvé dans le catalogue pour cette configuration.'
        );
      }

      const { error: revisionInsertError } = await supabase
        .from('tableau_revision')
        .insert([
          {
            id: prochaineId,
            turbine: selectedTurbineObj.name,
            type: selectedTypeObj.code,
            date_prevue: stopDate,
            disponibilite_pdr: '0%',
            article_manque: 0,
            statut_logistique: 'En attente',
            effectue: false,
          },
        ]);
      if (revisionInsertError) throw revisionInsertError;

      const pdrAInserer = catalogueData.map((item, index) => {
        const numeroLigneAligne = String(index + 1).padStart(2, '0');
        return {
          id: `${prochaineId}-${numeroLigneAligne}`,
          id_revision_planifiee: prochaineId,
          code_gse: item.code_gse,
          code_np: item.code_np,
          description: item.description,
          qtt: item.qtt !== null ? Number(item.qtt) : 0,
          quantite_allouee: 0,
          quantite_manquante: 0,
          disponible: false,
        };
      });

      if (pdrAInserer.length > 0) {
        const { error: pdrInsertError } = await supabase
          .from('pdr_revisions_programmees')
          .insert(pdrAInserer);
        if (pdrInsertError) throw pdrInsertError;
      }

      setSelectedTurbine('');
      setSelectedType('');
      setStopDate('');
      if (onRefresh) onRefresh();
      onClose();
    } catch (error: any) {
      console.error('Erreur VORTEX :', error);
      setErrorMessage(error.message || 'Une erreur est survenue.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Formulaire bloqué si stock en cours OU vérification en cours
  const formulaireBloque = isCheckingStock || stockEnCours;

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-2xl bg-slate-900 border-slate-700 text-white">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            Planifier une Nouvelle Révision
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 mt-6">
          {/* ✅ NOUVEAU : message d'attente en rouge */}
          {isCheckingStock && (
            <div className="flex items-center gap-2 bg-slate-800/60 border border-slate-600 text-slate-400 p-3 rounded-lg text-sm">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Vérification de l'état du stock...</span>
            </div>
          )}

          {!isCheckingStock && stockEnCours && (
            <div className="bg-red-500/10 border border-red-500 text-red-400 p-4 rounded-lg text-sm font-semibold text-center">
              ⚠️ Merci de patienter, vous ne pouvez pas planifier une révision
              actuellement. La synchronisation du stock est en cours...
            </div>
          )}

          {errorMessage && (
            <div className="bg-red-500/10 border border-red-500 text-red-400 p-3 rounded-lg text-sm">
              {errorMessage}
            </div>
          )}

          <div className="space-y-3">
            <Label className="text-slate-300 font-semibold">
              Sélectionner une Turbine
            </Label>
            <Select
              value={selectedTurbine}
              onValueChange={handleTurbineChange}
              disabled={formulaireBloque} // ✅ bloqué si stock en cours
            >
              <SelectTrigger className="bg-slate-800 border-slate-600 text-white disabled:opacity-50 disabled:cursor-not-allowed">
                <SelectValue placeholder="Choisir une turbine..." />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-600">
                {mockTurbines.map((turbine) => (
                  <SelectItem
                    key={turbine.id}
                    value={turbine.id}
                    className="text-white cursor-pointer"
                  >
                    {turbine.name} • {turbine.location}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label className="text-slate-300 font-semibold">
              Type de Révision
            </Label>
            <Select
              value={selectedType}
              onValueChange={setSelectedType}
              disabled={!selectedTurbine || formulaireBloque} // ✅ bloqué si stock en cours
            >
              <SelectTrigger className="bg-slate-800 border-slate-600 text-white disabled:opacity-50 disabled:cursor-not-allowed">
                <SelectValue
                  placeholder={
                    selectedTurbine
                      ? 'Choisir un type...'
                      : "Sélectionnez d'abord..."
                  }
                />
              </SelectTrigger>
              <SelectContent className="bg-slate-800 border-slate-600">
                {availableRevisionTypes.map((type) => (
                  <SelectItem
                    key={type.id}
                    value={type.id}
                    className="text-white cursor-pointer"
                  >
                    {type.description}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3">
            <Label className="text-slate-300 font-semibold">
              Date d&apos;Arrêt Prévue
            </Label>
            <Input
              type="date"
              value={stopDate}
              onChange={(e) => setStopDate(e.target.value)}
              className="bg-slate-800 border-slate-600 text-white disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={formulaireBloque} // ✅ bloqué si stock en cours
              required
            />
          </div>

          <div className="flex gap-3 justify-end pt-4 border-t border-slate-700">
            <Button
              type="button"
              onClick={onClose}
              variant="outline"
              className="border-slate-600 text-slate-300"
            >
              Annuler
            </Button>
            <Button
              type="submit"
              disabled={isSubmitting || formulaireBloque} // ✅ bloqué si stock en cours
              className="bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Création...' : 'Créer la Révision'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
