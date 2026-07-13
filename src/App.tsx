import { useState } from 'react';
import CandidatePortal from './components/CandidatePortal';
import HRDashboard from './components/HRDashboard';
import { Shield, Sparkles, User, Briefcase } from 'lucide-react';

export default function App() {
  const [role, setRole] = useState<'candidate' | 'hr'>('candidate');
  const [isCandidateLoggedIn, setIsCandidateLoggedIn] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 antialiased font-sans flex flex-col">
      {/* Top Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-sm shadow-slate-100/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-15 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-1.5 bg-indigo-600 text-white rounded-lg shadow-sm shadow-indigo-600/10">
              <Shield className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] text-indigo-600 font-bold uppercase tracking-wider flex items-center gap-1">
                Admissão Digital <Sparkles className="w-2.5 h-2.5" />
              </span>
              <h1 className="text-xs font-bold text-slate-900 tracking-tight leading-none mt-0.5">
                Portal de Admissão Segura
              </h1>
            </div>
          </div>

          {/* Role switcher tabs - Hidden when candidate is logged in */}
          {!isCandidateLoggedIn && (
            <div className="bg-slate-100 p-0.5 rounded-lg flex items-center gap-0.5 border border-slate-200/50">
              <button
                id="btn-role-candidate"
                onClick={() => setRole('candidate')}
                className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  role === 'candidate'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/30'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <User className="w-3 h-3" />
                Colaborador
              </button>
              <button
                id="btn-role-hr"
                onClick={() => setRole('hr')}
                className={`px-3 py-1 rounded-md text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                  role === 'hr'
                    ? 'bg-white text-slate-900 shadow-sm border border-slate-200/30'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                <Briefcase className="w-3 h-3" />
                Painel de RH
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {role === 'candidate' ? (
          <CandidatePortal onLoginStatusChange={setIsCandidateLoggedIn} />
        ) : (
          <HRDashboard />
        )}
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 border-t border-slate-800 text-slate-400 py-4 px-6 shrink-0 text-[10px] font-mono mt-auto">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-1">
            <span className="text-indigo-400 font-semibold uppercase tracking-wider">E2EE Ativo</span>
            <span className="text-slate-700">|</span>
            <span>Algoritmo: RSA-OAEP 2048 & AES-GCM 256</span>
            <span className="text-slate-700 hidden sm:inline">|</span>
            <span className="text-emerald-500 font-bold uppercase text-[9px]">LGPD Ativa</span>
          </div>
          <div className="flex items-center gap-4 text-slate-500">
            <span>© 2026 Portal de Admissão Segura</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
