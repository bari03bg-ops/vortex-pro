'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation'; // Importation du routeur pour la redirection

// Vos données exactes et réelles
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

export default function AdminImportPage() {
  const router = useRouter(); // Initialisation du routeur

  // États pour stocker la turbine sélectionnée et la révision sélectionnée
  const [selectedTurbineId, setSelectedTurbineId] = useState(
    mockTurbines[0].id
  );
  const [selectedRevisionCode, setSelectedRevisionCode] = useState('');

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    isError: boolean;
  } | null>(null);

  // 1. Trouver l'objet turbine actuellement sélectionné pour connaître sa série (KT ou MT)
  const currentTurbine = mockTurbines.find((t) => t.id === selectedTurbineId);

  // 2. Filtrer les types de révision autorisés pour cette série spécifique (KT ou MT)
  const filteredRevisionTypes = mockRevisionTypes.filter((revision) =>
    currentTurbine
      ? revision.allowedSeries.includes(currentTurbine.series)
      : false
  );

  // 3. Effet pour basculer automatiquement la révision si celle sélectionnée n'est plus valide après un changement de turbine
  useEffect(() => {
    if (filteredRevisionTypes.length > 0) {
      const isValid = filteredRevisionTypes.some(
        (r) => r.code === selectedRevisionCode
      );
      if (!isValid) {
        setSelectedRevisionCode(filteredRevisionTypes[0].code);
      }
    } else {
      setSelectedRevisionCode('');
    }
  }, [selectedTurbineId, filteredRevisionTypes, selectedRevisionCode]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setMessage(null);

    const reader = new FileReader();
    reader.onload = async (event) => {
      const arrayBuffer = event.target?.result as ArrayBuffer;
      const base64 = btoa(
        new Uint8Array(arrayBuffer).reduce(
          (data, byte) => data + String.fromCharCode(byte),
          ''
        )
      );

      try {
        const response = await fetch('/api/import-xml', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            xlsxContent: base64,
            // Envoi de la valeur brute exacte à stocker dans la colonne turbine_model (ex: "380KT")
            turbineModel: currentTurbine ? currentTurbine.name : 'Unknown',
            // Envoi de la valeur brute exacte à stocker dans la colonne revision_type (ex: "HGPI")
            revisionType: selectedRevisionCode,
          }),
        });

        const data = await response.json();

        if (response.ok) {
          setMessage({
            text: `✓ Modèle enregistré avec succès ! ID du Projet : ${data.id}`,
            isError: false,
          });
        } else {
          setMessage({
            text: `❌ Erreur base de données : ${
              data.message || "Impossible d'importer le modèle."
            }`,
            isError: true,
          });
        }
      } catch (error: any) {
        setMessage({
          text: `❌ Erreur réseau : ${error.message}`,
          isError: true,
        });
      } finally {
        setLoading(false);
      }
    };

    reader.readAsArrayBuffer(file);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-8 flex flex-col items-center">
      <div className="max-w-xl w-full bg-slate-900 rounded-xl shadow-xl p-6 border border-slate-800">
        {/* Entête avec bouton de retour rapide au dashboard en haut à droite */}
        <div className="mb-6 flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-bold text-cyan-400">
              VORTEX — Espace Admin
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Importation initiale des fichiers maîtres MS Project (.xml) pour
              vos templates.
            </p>
          </div>
          <button
            onClick={() => router.push('/')}
            className="text-xs bg-slate-800 hover:bg-slate-700 text-slate-300 px-3 py-1.5 rounded-lg border border-slate-700 transition-colors outline-none"
          >
            Quitter
          </button>
        </div>

        <div className="space-y-4">
          {/* Menu Déroulant Turbines - Format : 380KT "BRN" */}
          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-1">
              Sélectionner la Turbine :
            </label>
            <select
              value={selectedTurbineId}
              onChange={(e) => setSelectedTurbineId(e.target.value)}
              className="w-full border border-slate-700 rounded-lg p-2.5 bg-slate-800 text-slate-100 focus:ring-2 focus:ring-cyan-500 outline-none"
            >
              {mockTurbines.map((turbine) => (
                <option key={turbine.id} value={turbine.id}>
                  {turbine.name} "{turbine.location}"
                </option>
              ))}
            </select>
          </div>

          {/* Menu Déroulant Révisions Filtrées */}
          <div>
            <label className="block text-sm font-semibold text-slate-300 mb-1">
              Type de Révision (Filtré pour la série {currentTurbine?.series}) :
            </label>
            <select
              value={selectedRevisionCode}
              onChange={(e) => setSelectedRevisionCode(e.target.value)}
              className="w-full border border-slate-700 rounded-lg p-2.5 bg-slate-800 text-slate-100 focus:ring-2 focus:ring-cyan-500 outline-none"
            >
              {filteredRevisionTypes.map((revision) => (
                <option key={revision.id} value={revision.code}>
                  {revision.code} — {revision.description} ({revision.duration}{' '}
                  jrs)
                </option>
              ))}
            </select>
          </div>

          {/* Zone d'importation de fichier */}
          <div className="pt-4">
            <span className="block text-sm font-semibold text-slate-300 mb-2">
              Fichier Master XML MS Project correspondant :
            </span>
            <label
              className={`flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors ${
                loading
                  ? 'border-slate-700 bg-slate-800/50'
                  : 'border-cyan-500/30 bg-cyan-950/10 hover:bg-cyan-950/20'
              }`}
            >
              <div className="flex flex-col items-center space-y-2">
                <svg
                  className="w-10 h-10 text-cyan-400"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                  xmlns="http://www.w3.org/2000/svg"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  ></path>
                </svg>
                <p className="text-sm font-medium text-cyan-400">
                  {loading
                    ? 'Analyse et injection en cours...'
                    : 'Cliquez pour charger le fichier .xml'}
                </p>
                <p className="text-xs text-slate-500">
                  Format attendu : Excel (.xlsx)
                </p>
              </div>
              <input
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={handleFileChange}
                disabled={loading}
              />
            </label>
          </div>
        </div>

        {/* Section d'affichage des messages de statut et bouton retour */}
        {message && (
          <div
            className={`mt-6 p-4 rounded-lg text-sm font-medium border flex flex-col gap-3 ${
              message.isError
                ? 'bg-red-950/40 border-red-900 text-red-400'
                : 'bg-emerald-950/40 border-emerald-900 text-emerald-400'
            }`}
          >
            <div>{message.text}</div>

            {/* Si le modèle est importé avec succès, on affiche le gros bouton de retour au Dashboard */}
            {!message.isError && (
              <button
                onClick={() => router.push('/')}
                className="mt-1 w-full bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-lg py-2 px-4 text-center transition-colors shadow-md outline-none border-none"
              >
                ← Retour au Dashboard
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
