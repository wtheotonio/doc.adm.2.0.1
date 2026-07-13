import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, query, where, getDocs, doc, getDoc, updateDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { arrayBufferToBase64 } from '../crypto';
import { compressImage, getDocumentLabel, formatDate } from '../utils';
import { Candidate, EncryptedDocument } from '../types';

import { 
  ShieldCheck, 
  UploadCloud, 
  CheckCircle, 
  AlertCircle, 
  FileText, 
  Clock, 
  Lock, 
  User, 
  Mail, 
  ArrowRight,
  Sparkles,
  Info,
  Save,
  LogOut,
  Bus,
  CreditCard
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface CandidatePortalProps {
  onLoginStatusChange?: (loggedIn: boolean) => void;
}

export default function CandidatePortal({ onLoginStatusChange }: CandidatePortalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [cpfInput, setCpfInput] = useState('');
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [documents, setDocuments] = useState<EncryptedDocument[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploadingDocType, setUploadingDocType] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [docNumbers, setDocNumbers] = useState<Record<string, string>>({});
  const [loginMethod, setLoginMethod] = useState<'credentials' | 'cpf'>('credentials');
  const [usernameInput, setUsernameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  // Transport details states
  const [routeGoA, setRouteGoA] = useState('');
  const [valueGoA, setValueGoA] = useState('');
  const [routeGoB, setRouteGoB] = useState('');
  const [valueGoB, setValueGoB] = useState('');
  const [routeGoC, setRouteGoC] = useState('');
  const [valueGoC, setValueGoC] = useState('');

  const [routeReturnA, setRouteReturnA] = useState('');
  const [valueReturnA, setValueReturnA] = useState('');
  const [routeReturnB, setRouteReturnB] = useState('');
  const [valueReturnB, setValueReturnB] = useState('');
  const [routeReturnC, setRouteReturnC] = useState('');
  const [valueReturnC, setValueReturnC] = useState('');

  const [cardBilheteUnico, setCardBilheteUnico] = useState('');
  const [cardRioCard, setCardRioCard] = useState('');
  const [cardJae, setCardJae] = useState('');
  const [benefitType, setBenefitType] = useState<'ticket' | 'fuel'>('ticket');
  const [cardFuelVoucher, setCardFuelVoucher] = useState('');

  // Synchronize transportation values when candidate loads or updates
  useEffect(() => {
    if (candidate) {
      setRouteGoA(candidate.routeGoA || '');
      setValueGoA(candidate.valueGoA || '');
      setRouteGoB(candidate.routeGoB || '');
      setValueGoB(candidate.valueGoB || '');
      setRouteGoC(candidate.routeGoC || '');
      setValueGoC(candidate.valueGoC || '');
      
      setRouteReturnA(candidate.routeReturnA || '');
      setValueReturnA(candidate.valueReturnA || '');
      setRouteReturnB(candidate.routeReturnB || '');
      setValueReturnB(candidate.valueReturnB || '');
      setRouteReturnC(candidate.routeReturnC || '');
      setValueReturnC(candidate.valueReturnC || '');
      
      setCardBilheteUnico(candidate.cardBilheteUnico || '');
      setCardRioCard(candidate.cardRioCard || '');
      setCardJae(candidate.cardJae || '');
      setBenefitType(candidate.benefitType || 'ticket');
      setCardFuelVoucher(candidate.cardFuelVoucher || '');
    }
  }, [candidate?.id, candidate?.benefitType]);

  // Set candidate and notify parent
  const handleSetCandidate = (cand: Candidate | null) => {
    setCandidate(cand);
    if (onLoginStatusChange) {
      onLoginStatusChange(!!cand);
    }
  };

  // Sync document numbers from existing uploaded documents
  useEffect(() => {
    if (documents.length === 0) return;
    setDocNumbers((prev) => {
      const updated = { ...prev };
      let changed = false;
      documents.forEach((doc) => {
        if (doc.docNumber && updated[doc.type] !== doc.docNumber) {
          updated[doc.type] = doc.docNumber;
          changed = true;
        }
      });
      return changed ? updated : prev;
    });
  }, [documents]);

  // Listen for documents updates if logged in
  useEffect(() => {
    if (!candidate) return;

    const q = query(collection(db, 'documents'), where('candidateId', '==', candidate.id));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const docsList: EncryptedDocument[] = [];
      snapshot.forEach((docSnapshot) => {
        docsList.push({ id: docSnapshot.id, ...docSnapshot.data() } as EncryptedDocument);
      });
      setDocuments(docsList);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'documents');
    });

    return () => unsubscribe();
  }, [candidate]);

  // Listen for candidate profile updates if logged in (real-time approval/rejection)
  useEffect(() => {
    if (!candidate) return;

    const unsubscribe = onSnapshot(doc(db, 'candidates', candidate.id), (snapshot) => {
      if (snapshot.exists()) {
        handleSetCandidate({ id: snapshot.id, ...snapshot.data() } as Candidate);
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `candidates/${candidate.id}`);
    });

    return () => unsubscribe();
  }, [candidate?.id]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    if (loginMethod === 'cpf') {
      const cleanCpf = cpfInput.replace(/\D/g, '');
      if (cleanCpf.length !== 11) {
        setError('O CPF deve conter exatamente 11 dígitos numéricos.');
        setLoading(false);
        return;
      }

      try {
        const q = query(
          collection(db, 'candidates'), 
          where('email', '==', emailInput.trim().toLowerCase()),
          where('cpf', '==', cleanCpf)
        );
        let snapshot;
        try {
          snapshot = await getDocs(q);
        } catch (err: any) {
          handleFirestoreError(err, OperationType.GET, 'candidates');
          setLoading(false);
          return;
        }
        
        if (snapshot.empty) {
          setError('Colaborador não encontrado. Verifique os dados ou solicite suas credenciais com o RH.');
          setLoading(false);
          return;
        }

        const userDoc = snapshot.docs[0];
        handleSetCandidate({ id: userDoc.id, ...userDoc.data() } as Candidate);
      } catch (err: any) {
        console.error(err);
        setError(`Erro ao realizar login no portal de admissão: ${err.message || err}`);
      } finally {
        setLoading(false);
      }
    } else {
      // Login with Username and Password
      if (!usernameInput.trim() || !passwordInput.trim()) {
        setError('Por favor, informe o usuário e a senha.');
        setLoading(false);
        return;
      }

      try {
        const q = query(
          collection(db, 'candidates'), 
          where('username', '==', usernameInput.trim().toLowerCase()),
          where('password', '==', passwordInput.trim())
        );
        let snapshot;
        try {
          snapshot = await getDocs(q);
        } catch (err: any) {
          handleFirestoreError(err, OperationType.GET, 'candidates');
          setLoading(false);
          return;
        }
        
        if (snapshot.empty) {
          setError('Usuário ou senha inválidos. Solicite suas credenciais com o RH.');
          setLoading(false);
          return;
        }

        const userDoc = snapshot.docs[0];
        handleSetCandidate({ id: userDoc.id, ...userDoc.data() } as Candidate);
      } catch (err: any) {
        console.error(err);
        setError(`Erro ao realizar login: ${err.message || err}`);
      } finally {
        setLoading(false);
      }
    }
  };

  const handleFileUpload = async (docType: string, file: File) => {
    setError(null);
    setSuccessMessage(null);

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Formato inválido. Apenas arquivos PDF coloridos e legíveis são permitidos.');
      return;
    }

    setUploadingDocType(docType);

    try {
      // 1. Compress Image (resizes and optimizes local images, keeping original raw array buffers for other types)
      const compressedBuffer = await compressImage(file);

      // 2. Convert to Base64 (plain, unencrypted)
      const base64Data = arrayBufferToBase64(compressedBuffer);

      // 3. Save directly to Firestore
      const docId = `${candidate!.id}_${docType}`;
      const newDoc: EncryptedDocument = {
        id: docId,
        candidateId: candidate!.id,
        type: docType,
        fileName: file.name,
        fileType: (file.type && file.type.startsWith('image/') ? 'image/jpeg' : file.type) || 'application/octet-stream', // Fallback for files with empty types or undefined types
        encryptedData: base64Data,
        encryptedKey: "", // Indicates unencrypted
        iv: "",
        status: 'pending',
        docNumber: docNumbers[docType] || '',
        uploadedAt: Date.now()
      };

      try {
        await setDoc(doc(db, 'documents', docId), newDoc);
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `documents/${docId}`);
      }
      setSuccessMessage(`Documento "${getDocumentLabel(docType)}" foi enviado com sucesso!`);
    } catch (err: any) {
      console.error(err);
      setError(`Falha ao enviar o documento: ${err.message}`);
    } finally {
      setUploadingDocType(null);
    }
  };

  const finalizeAdmission = async () => {
    if (!candidate) return;
    setLoading(true);
    try {
      try {
        await updateDoc(doc(db, 'candidates', candidate.id), {
          status: 'submitted',
          submittedAt: Date.now()
        });
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `candidates/${candidate.id}`);
      }
      setSuccessMessage('Dossiê de admissão enviado para análise do RH!');
    } catch (err: any) {
      console.error(err);
      setError('Falha ao finalizar o envio.');
    } finally {
      setLoading(false);
    }
  };

  const getDocStatus = (type: string) => {
    const found = documents.find((d) => d.type === type);
    return found ? found : null;
  };

  const requiredDocTypes = [
    'rg', 'cpf', 'residence', 'ctps', 'photo',
    'voter_card', 'reservista', 'schooling', 'cnh', 'civil_status',
    'spouse_cpf', 'children_cpf', 'vaccine_emp', 'vaccine_child', 'bank_acc'
  ];

  const isDocOptional = (type: string): boolean => {
    return [
      'voter_card', 'reservista', 'schooling', 'cnh', 'civil_status',
      'spouse_cpf', 'children_cpf', 'vaccine_emp', 'vaccine_child', 'bank_acc'
    ].includes(type);
  };

  const isAddedDocType = (type: string): boolean => {
    return [
      'voter_card', 'reservista', 'schooling', 'cnh', 'civil_status',
      'spouse_cpf', 'children_cpf', 'vaccine_emp', 'vaccine_child', 'bank_acc'
    ].includes(type);
  };

  const getDocNumberLabel = (type: string): string => {
    switch (type) {
      case 'rg': return 'Número do RG (com Órgão Expedidor)';
      case 'cpf': return 'Número do CPF (apenas números)';
      case 'residence': return 'CEP / Detalhes do Endereço de Residência';
      case 'ctps': return 'Número e Série da Carteira de Trabalho (CTPS)';
      case 'voter_card': return 'Título de Eleitor (Número/Zona/Seção)';
      case 'reservista': return 'Número de Reservista (RA)';
      case 'schooling': return 'Número do Registro / Certificado de Escolaridade';
      case 'cnh': return 'Número de Registro da CNH';
      case 'civil_status': return 'Número do Termo / Matrícula (Certidão)';
      case 'spouse_cpf': return 'CPF do Cônjuge (Apenas números)';
      case 'children_cpf': return 'CPF(s) do(s) Filho(s) Menor(es) de 14 anos';
      case 'vaccine_emp': return 'Número da Carteira de Vacinação';
      case 'vaccine_child': return 'Número da Carteira de Vacinação dos Filhos';
      case 'bank_acc': return 'Dados Bancários (Banco, Agência, Conta e Tipo)';
      default: return 'Número do Documento / Identificação';
    }
  };

  const handleSaveDocNumber = async (docType: string, number: string) => {
    try {
      const docId = `${candidate!.id}_${docType}`;
      const docStatus = getDocStatus(docType);
      if (docStatus) {
        await updateDoc(doc(db, 'documents', docId), {
          docNumber: number
        });
        setSuccessMessage(`Número do documento "${getDocumentLabel(docType)}" atualizado com sucesso!`);
      } else {
        setDocNumbers(prev => ({ ...prev, [docType]: number }));
        setSuccessMessage(`Número do documento "${getDocumentLabel(docType)}" salvo temporariamente no formulário. Faça o upload do arquivo para concluir o envio!`);
      }
    } catch (err: any) {
      console.error(err);
      setError(`Erro ao salvar número do documento: ${err.message}`);
    }
  };

  const handleSaveTransport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidate) return;
    setError(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      try {
        await updateDoc(doc(db, 'candidates', candidate.id), {
          routeGoA,
          valueGoA,
          routeGoB,
          valueGoB,
          routeGoC,
          valueGoC,
          routeReturnA,
          valueReturnA,
          routeReturnB,
          valueReturnB,
          routeReturnC,
          valueReturnC,
          cardBilheteUnico,
          cardRioCard,
          cardJae,
          benefitType,
          cardFuelVoucher
        });
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `candidates/${candidate.id}`);
      }
      setSuccessMessage('Informações de transporte e cartões salvas com sucesso!');
    } catch (err: any) {
      console.error(err);
      setError(`Erro ao salvar dados de transporte: ${err.message || err}`);
    } finally {
      setLoading(false);
    }
  };

  const allUploaded = requiredDocTypes.every((type) => {
    if (isDocOptional(type)) return true;
    const docStatus = getDocStatus(type);
    return docStatus && (docStatus.status === 'approved' || docStatus.status === 'pending');
  });

  if (!candidate) {
    return (
      <div className="max-w-md mx-auto my-8" id="login-container">
        <motion.div 
          initial={{ opacity: 0, y: 15 }} 
          animate={{ opacity: 1, y: 0 }}
          className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm"
        >
          <div className="text-center mb-5">
            <div className="mx-auto w-10 h-10 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center mb-2.5">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">Portal do Colaborador</h2>
            <p className="text-slate-500 text-xs mt-1 leading-relaxed">
              Faça upload seguro de seus documentos admissionais de forma simples e rápida.
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600 flex items-start gap-2 mb-4">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex bg-slate-100 p-1 rounded-lg gap-1 border border-slate-200/60 mb-5">
            <button
              id="tab-login-credentials"
              type="button"
              onClick={() => setLoginMethod('credentials')}
              className={`flex-1 py-1.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                loginMethod === 'credentials'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Usuário e Senha
            </button>
            <button
              id="tab-login-cpf"
              type="button"
              onClick={() => setLoginMethod('cpf')}
              className={`flex-1 py-1.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                loginMethod === 'cpf'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              CPF e E-mail
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-3.5">
            {loginMethod === 'cpf' ? (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">E-mail Corporativo / Pessoal</label>
                  <div className="relative">
                    <input
                      id="email-input"
                      type="email"
                      required
                      placeholder="nome@email.com"
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9"
                    />
                    <Mail className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">CPF (Apenas números)</label>
                  <div className="relative">
                    <input
                      id="cpf-input"
                      type="text"
                      required
                      placeholder="00011122233"
                      value={cpfInput}
                      onChange={(e) => setCpfInput(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9"
                    />
                    <User className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Nome de Usuário</label>
                  <div className="relative">
                    <input
                      id="username-input"
                      type="text"
                      required
                      placeholder="Insira seu usuário"
                      value={usernameInput}
                      onChange={(e) => setUsernameInput(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9"
                    />
                    <User className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">Senha de Acesso</label>
                  <div className="relative">
                    <input
                      id="password-input"
                      type="password"
                      required
                      placeholder="••••••••"
                      value={passwordInput}
                      onChange={(e) => setPasswordInput(e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9"
                    />
                    <Lock className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                  </div>
                </div>
              </>
            )}

            <button
              id="login-btn"
              type="submit"
              disabled={loading}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-2.5 rounded-lg text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Carregando...' : 'Acessar Meu Portal'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </form>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-5" id="candidate-portal-container">
      {/* Welcome Banner */}
      <div className="bg-slate-900 text-white rounded-xl p-5 md:p-6 relative overflow-hidden shadow-sm">
        {/* Logout Button */}
        <div className="absolute top-4 right-4 z-20">
          <button
            onClick={() => handleSetCandidate(null)}
            className="flex items-center gap-1.5 text-[10px] font-bold text-slate-300 hover:text-white bg-slate-800/80 hover:bg-slate-800 border border-slate-700/60 px-2.5 py-1.5 rounded-lg transition-all cursor-pointer shadow-sm"
          >
            <LogOut className="w-3 h-3 text-red-400" />
            Sair do Portal
          </button>
        </div>
        <div className="absolute top-0 right-0 p-6 opacity-5 pointer-events-none">
          <ShieldCheck className="w-32 h-32" />
        </div>
        <div className="relative z-10 max-w-2xl">
          <span className="bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
            Portal de Admissão Ativo
          </span>
          <h1 className="text-xl md:text-2xl font-extrabold tracking-tight mt-3">Bem-vindo, {candidate.name}!</h1>
          <p className="text-slate-300 text-xs mt-1.5 leading-relaxed">
            Estamos felizes em receber você no nosso time! Para dar início à sua contratação como <strong className="text-white">{candidate.role}</strong>, por favor faça o upload seguro dos documentos solicitados abaixo.
          </p>
          <div className="mt-3.5 flex flex-wrap gap-2.5 text-[10px] text-slate-400 font-mono">
            <span className="flex items-center gap-1 bg-slate-800/80 px-2.5 py-1 rounded-md border border-slate-700/60">
              <Clock className="w-3 h-3 text-slate-500" /> Adicionado em: {formatDate(candidate.createdAt)}
            </span>
            <span className="flex items-center gap-1 bg-slate-800/80 px-2.5 py-1 rounded-md border border-slate-700/60">
              <User className="w-3 h-3 text-slate-500" /> CPF: {candidate.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")}
            </span>
          </div>
        </div>
      </div>

      {/* Security Status Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-sm">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg shrink-0 bg-emerald-100 text-emerald-700">
              <ShieldCheck id="security-shield-status" className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                Conexão Segura Ativa
                <span className="bg-emerald-100 text-emerald-800 text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">SSL/TLS</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                Seus arquivos são transmitidos e armazenados com segurança diretamente nos servidores do portal de admissão.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Vale Transporte and Tickets Section */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 shadow-sm" id="vale-transporte-section">
        <div className="mb-4 flex items-center gap-2.5 border-b border-slate-100 pb-4">
          <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg">
            <Bus className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900 tracking-tight">Vale Transporte e Controle de Trajeto</h2>
            <p className="text-slate-500 text-[11px] mt-0.5">Preencha as informações do seu trajeto diário (Ida/Volta) e números dos cartões de passagem.</p>
          </div>
        </div>

        <form onSubmit={handleSaveTransport} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* TRAJETO IDA */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 border-b border-slate-150 pb-2">
                <span className="w-2 h-2 rounded-full bg-indigo-500"></span>
                Trajeto de Ida (Casa para o Trabalho)
              </h3>
              
              <div className="space-y-3">
                {/* Ida A */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Trajeto Ida A (ex: Ônibus 415)</label>
                    <input
                      id="input-routeGoA"
                      type="text"
                      placeholder="Meio de transporte / Linha"
                      value={routeGoA}
                      onChange={(e) => setRouteGoA(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Valor (R$)</label>
                    <input
                      id="input-valueGoA"
                      type="text"
                      placeholder="0,00"
                      value={valueGoA}
                      onChange={(e) => setValueGoA(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800 font-mono"
                    />
                  </div>
                </div>

                {/* Ida B */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Trajeto Ida B</label>
                    <input
                      id="input-routeGoB"
                      type="text"
                      placeholder="Meio de transporte / Linha"
                      value={routeGoB}
                      onChange={(e) => setRouteGoB(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Valor (R$)</label>
                    <input
                      id="input-valueGoB"
                      type="text"
                      placeholder="0,00"
                      value={valueGoB}
                      onChange={(e) => setValueGoB(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800 font-mono"
                    />
                  </div>
                </div>

                {/* Ida C */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Trajeto Ida C</label>
                    <input
                      id="input-routeGoC"
                      type="text"
                      placeholder="Meio de transporte / Linha"
                      value={routeGoC}
                      onChange={(e) => setRouteGoC(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Valor (R$)</label>
                    <input
                      id="input-valueGoC"
                      type="text"
                      placeholder="0,00"
                      value={valueGoC}
                      onChange={(e) => setValueGoC(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* TRAJETO VOLTA */}
            <div className="space-y-4">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5 border-b border-slate-150 pb-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                Trajeto de Volta (Trabalho para Casa)
              </h3>

              <div className="space-y-3">
                {/* Volta A */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Trajeto Volta A (ex: Metrô L1)</label>
                    <input
                      id="input-routeReturnA"
                      type="text"
                      placeholder="Meio de transporte / Linha"
                      value={routeReturnA}
                      onChange={(e) => setRouteReturnA(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Valor (R$)</label>
                    <input
                      id="input-valueReturnA"
                      type="text"
                      placeholder="0,00"
                      value={valueReturnA}
                      onChange={(e) => setValueReturnA(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800 font-mono"
                    />
                  </div>
                </div>

                {/* Volta B */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Trajeto Volta B</label>
                    <input
                      id="input-routeReturnB"
                      type="text"
                      placeholder="Meio de transporte / Linha"
                      value={routeReturnB}
                      onChange={(e) => setRouteReturnB(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Valor (R$)</label>
                    <input
                      id="input-valueReturnB"
                      type="text"
                      placeholder="0,00"
                      value={valueReturnB}
                      onChange={(e) => setValueReturnB(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800 font-mono"
                    />
                  </div>
                </div>

                {/* Volta C */}
                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Trajeto Volta C</label>
                    <input
                      id="input-routeReturnC"
                      type="text"
                      placeholder="Meio de transporte / Linha"
                      value={routeReturnC}
                      onChange={(e) => setRouteReturnC(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-500 mb-1">Valor (R$)</label>
                    <input
                      id="input-valueReturnC"
                      type="text"
                      placeholder="0,00"
                      value={valueReturnC}
                      onChange={(e) => setValueReturnC(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* PASS TICKET / FUEL CARDS OPTION */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-slate-500" />
                  Opção de Auxílio Transporte ou Combustível
                </h3>
                <p className="text-[10px] text-slate-500 mt-0.5">Selecione se deseja receber vale transporte em cartões de passagem ou auxílio combustível.</p>
              </div>
              
              <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-lg self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setBenefitType('ticket')}
                  className={`px-3 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                    benefitType === 'ticket'
                      ? 'bg-white text-indigo-600 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Bilhetes de Passagem
                </button>
                <button
                  type="button"
                  onClick={() => setBenefitType('fuel')}
                  className={`px-3 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                    benefitType === 'fuel'
                      ? 'bg-white text-indigo-600 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Vale Combustível
                </button>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {benefitType === 'ticket' ? (
                <motion.div
                  key="ticket-inputs"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.15 }}
                  className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-slate-50/50 p-4 rounded-lg border border-slate-150"
                >
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Utilizará Bilhete Único?</label>
                    <select
                      id="select-cardBilheteUnico"
                      value={cardBilheteUnico}
                      onChange={(e) => setCardBilheteUnico(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    >
                      <option value="">Selecione...</option>
                      <option value="Sim">Sim</option>
                      <option value="Não">Não</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Utilizará RioCard?</label>
                    <select
                      id="select-cardRioCard"
                      value={cardRioCard}
                      onChange={(e) => setCardRioCard(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    >
                      <option value="">Selecione...</option>
                      <option value="Sim">Sim</option>
                      <option value="Não">Não</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Utilizará JÁE?</label>
                    <select
                      id="select-cardJae"
                      value={cardJae}
                      onChange={(e) => setCardJae(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    >
                      <option value="">Selecione...</option>
                      <option value="Sim">Sim</option>
                      <option value="Não">Não</option>
                    </select>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="fuel-inputs"
                  initial={{ opacity: 0, y: 5 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -5 }}
                  transition={{ duration: 0.15 }}
                  className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50/50 p-4 rounded-lg border border-slate-150"
                >
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Deseja Vale Combustível?</label>
                    <select
                      id="select-cardFuelVoucher"
                      value={cardFuelVoucher}
                      onChange={(e) => setCardFuelVoucher(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all text-slate-800"
                    >
                      <option value="">Selecione...</option>
                      <option value="Sim">Sim</option>
                      <option value="Não">Não</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 mb-1">Aviso / Termo de Uso de Combustível</label>
                    <div className="text-[10px] text-slate-500 leading-relaxed bg-white border border-slate-150 p-2.5 rounded-md font-medium">
                      O auxílio combustível será creditado em cartão específico ou reembolso, conforme política interna de benefícios para veículos próprios.
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div className="flex justify-end pt-2">
            <button
              id="save-transport-btn"
              type="submit"
              disabled={loading}
              className="bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs px-4 py-2 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {loading ? 'Salvando...' : 'Salvar Dados de Transporte'}
            </button>
          </div>
        </form>
      </div>

      {/* Upload Progress checklist */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 shadow-sm">
        <div className="mb-5 flex justify-between items-center border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-base font-bold text-blue-600 tracking-tight uppercase">SEUS DOCUMENTOS ADMISSIONAIS, SOMENTE PDF LEGÍVEL COLORIDO</h2>
            <p className="text-slate-500 text-[11px] mt-0.5">Envie seus arquivos admissionais exclusivamente em formato PDF colorido e legível.</p>
          </div>
          <span className="bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md text-[11px] font-bold border border-slate-200/50">
            {documents.filter(d => d.status === 'approved' || d.status === 'pending').length} de {requiredDocTypes.length} enviados
          </span>
        </div>

        {error && (
          <div className="p-3.5 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600 flex items-start gap-2 mb-4">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMessage && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-700 flex items-start gap-2 mb-4">
            <CheckCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{successMessage}</span>
          </div>
        )}

        <div className="space-y-3">
          {requiredDocTypes.map((type) => {
            const docStatus = getDocStatus(type);
            const isUploading = uploadingDocType === type;

            return (
              <div 
                key={type} 
                className={`border rounded-lg p-3.5 transition-all ${
                  docStatus?.status === 'approved' 
                    ? 'border-emerald-100 bg-emerald-50/15' 
                    : docStatus?.status === 'rejected'
                    ? 'border-red-100 bg-red-50/15'
                    : docStatus?.status === 'pending'
                    ? 'border-indigo-100 bg-indigo-50/15'
                    : 'border-slate-200/60 bg-slate-50/30'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div className={`p-2 rounded-lg shrink-0 ${
                      docStatus?.status === 'approved'
                        ? 'bg-emerald-100 text-emerald-700'
                        : docStatus?.status === 'rejected'
                        ? 'bg-red-100 text-red-700'
                        : docStatus?.status === 'pending'
                        ? 'bg-indigo-100 text-indigo-700'
                        : 'bg-slate-200/80 text-slate-500'
                    }`}>
                      <FileText className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-slate-900 leading-tight">{getDocumentLabel(type)}</h3>
                      {docStatus ? (
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          Arquivo: <span className="font-mono text-slate-700 font-medium">{docStatus.fileName}</span> • Enviado em: {formatDate(docStatus.uploadedAt)}
                        </p>
                      ) : (
                        <p className="text-[10px] text-slate-400 mt-0.5">{isDocOptional(type) ? 'Opcional' : 'Obrigatório'} • Criptografado localmente no envio</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5 shrink-0">
                    {/* Status badges */}
                    {docStatus && (
                      <div className="flex items-center gap-1.5">
                        {docStatus.status === 'pending' && (
                          <span className="flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-100 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                            <Clock className="w-3 h-3" /> Aguardando Análise
                          </span>
                        )}
                        {docStatus.status === 'approved' && (
                          <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                            <CheckCircle className="w-3 h-3" /> Aprovado
                          </span>
                        )}
                        {docStatus.status === 'rejected' && (
                          <span className="flex items-center gap-1 bg-red-50 text-red-700 border border-red-100 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider">
                            <AlertCircle className="w-3 h-3" /> Rejeitado
                          </span>
                        )}
                      </div>
                    )}

                    {/* File inputs or Upload triggers */}
                    {(!docStatus || docStatus.status === 'rejected') && (
                      <label className={`cursor-pointer flex items-center justify-center gap-1 px-2.5 py-1.5 border rounded-lg text-[11px] font-bold transition-all ${
                        isUploading 
                          ? 'bg-slate-200 text-slate-400 border-slate-200 pointer-events-none' 
                          : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-250 hover:border-slate-350 shadow-sm'
                      }`}>
                        <UploadCloud className="w-3.5 h-3.5" />
                        {isUploading ? 'Enviando...' : docStatus ? 'Reenviar' : 'Enviar'}
                        <input
                          id={`upload-${type}`}
                          type="file"
                          accept="application/pdf"
                          disabled={isUploading}
                          onChange={(e) => {
                            if (e.target.files && e.target.files[0]) {
                               handleFileUpload(type, e.target.files[0]);
                            }
                          }}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                {/* Document Number Field for Documents */}
                {type !== 'photo' && (
                  <div className="mt-3 pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-end sm:items-center gap-3">
                    <div className="flex-1 w-full">
                      <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wide mb-1">
                        {getDocNumberLabel(type)}
                      </label>
                      <input
                        type="text"
                        placeholder={`Digite o número / dados...`}
                        value={docNumbers[type] || ''}
                        onChange={(e) => setDocNumbers(prev => ({ ...prev, [type]: e.target.value }))}
                        className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-md text-xs focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all placeholder:text-slate-400 font-medium text-slate-800"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSaveDocNumber(type, docNumbers[type] || '')}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-250 hover:border-slate-350 font-bold text-[10px] px-3 py-1.5 rounded transition-all flex items-center gap-1 cursor-pointer w-full sm:w-auto justify-center self-end sm:self-auto shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Salvar Número
                    </button>
                  </div>
                )}

                {/* Display feedback for rejected files */}
                {docStatus?.status === 'rejected' && docStatus.rejectionReason && (
                  <div className="mt-2 bg-red-50 border border-red-100/50 p-2.5 rounded-lg text-[11px] text-red-800 font-medium">
                    <strong>Motivo da rejeição:</strong> {docStatus.rejectionReason}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Finalize section */}
        {candidate.status === 'pending' && (
          <div className="mt-6 pt-5 border-t border-slate-150 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-indigo-50/50 p-4.5 rounded-xl border border-indigo-100">
            <div>
              <h4 className="text-xs font-bold text-slate-900">Tudo pronto para enviar ao RH?</h4>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {allUploaded 
                  ? 'Todos os documentos obrigatórios foram carregados de forma segura.' 
                  : 'Recomendamos enviar todos os documentos obrigatórios antes de finalizar.'}
              </p>
            </div>
            <button
              id="finalize-btn"
              onClick={finalizeAdmission}
              disabled={loading || !allUploaded}
              className={`px-5 py-2 rounded-lg text-xs font-bold transition-all shrink-0 cursor-pointer ${
                allUploaded 
                  ? 'bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm' 
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed'
              }`}
            >
              {loading ? 'Processando...' : 'Finalizar Envio do Dossiê'}
            </button>
          </div>
        )}

        {candidate.status === 'submitted' && (
          <div className="mt-6 bg-emerald-50 border border-emerald-100 p-4.5 rounded-xl flex items-start gap-3">
            <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
            <div>
              <h4 className="text-xs font-bold text-emerald-900">Dossiê Admissional em Análise</h4>
              <p className="text-[11px] text-emerald-700 mt-1 leading-relaxed">
                Parabéns! Suas informações foram transmitidas com sucesso de forma 100% criptografada ao Departamento Pessoal. Você receberá um e-mail de confirmação assim que sua contratação for aprovada.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
