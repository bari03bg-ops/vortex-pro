'use client';

import { useState } from 'react';
import {
  Menu,
  X,
  Home,
  Wrench,
  BarChart3,
  Settings,
  LogOut,
  User,
  UploadCloud,
  CalendarDays,
} from 'lucide-react';
import { Button } from './ui/button';

interface SidebarProps {
  onPlanRevision: () => void;
  activeTab: string;
  setActiveTab: (tab: string) => void;
}

export function Sidebar({
  onPlanRevision,
  activeTab,
  setActiveTab,
}: SidebarProps) {
  const [isOpen, setIsOpen] = useState(false);

  const menuItems = [
    { id: 'dashboard', icon: Home, label: 'Dashboard' },
    { id: 'planning', icon: CalendarDays, label: 'Plan de Charge & Arrêts' },
    { id: 'admin', icon: UploadCloud, label: 'Importer XLSX (Template)' },
    { id: 'analytics', icon: BarChart3, label: 'Analytics' },
    { id: 'settings', icon: Settings, label: 'Paramètres' },
  ];

  return (
    <>
      {/* Mobile Toggle */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed top-4 left-4 z-50 md:hidden p-2 rounded-lg bg-slate-800 text-cyan-400 hover:bg-slate-700 transition-colors"
      >
        {isOpen ? <X size={24} /> : <Menu size={24} />}
      </button>

      {/* Sidebar Overlay (Mobile) */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-30 md:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar Layout */}
      <aside
        className={`fixed left-0 top-0 h-screen w-64 bg-gradient-to-b from-slate-900 to-slate-800 border-r border-slate-700 z-40 flex flex-col transition-transform duration-300 md:translate-x-0 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Header Title */}
        <div className="p-6 border-b border-slate-700">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-cyan-500/20 flex items-center justify-center">
              <Wrench className="w-6 h-6 text-cyan-400" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-white tracking-wide">
                VORTEX
              </h1>
              <p className="text-xs text-slate-400">Maintenance Hub</p>
            </div>
          </div>
        </div>

        {/* Liens de Navigation par Gestion d'État */}
        <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
          {menuItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setIsOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-all duration-150 ${
                  isActive
                    ? 'bg-cyan-950/60 text-cyan-400 border border-cyan-800/50 shadow-inner'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-cyan-400'
                }`}
              >
                <item.icon
                  size={18}
                  className={isActive ? 'text-cyan-400' : 'text-slate-400'}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Action Button */}
        <div className="p-4 border-t border-slate-700">
          <Button
            onClick={() => {
              onPlanRevision();
              setIsOpen(false);
            }}
            className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white font-semibold rounded-lg py-5 transition-all duration-200 shadow-lg hover:shadow-cyan-500/30"
          >
            <Wrench size={18} className="mr-2" />
            Planifier une Révision
          </Button>
        </div>

        {/* Profile */}
        <div className="p-4 border-t border-slate-700 space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center">
              <User size={20} className="text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                Admin User
              </p>
              <div className="flex items-center gap-1">
                <div className="w-2 h-2 rounded-full bg-emerald-400" />
                <p className="text-xs text-slate-400">En ligne</p>
              </div>
            </div>
          </div>
          <Button
            variant="outline"
            className="w-full border-slate-600 text-slate-300 hover:bg-slate-700 hover:text-slate-100 transition-colors"
          >
            <LogOut size={16} className="mr-2" />
            Déconnexion
          </Button>
        </div>
      </aside>

      <div className="hidden md:block w-64" />
    </>
  );
}
