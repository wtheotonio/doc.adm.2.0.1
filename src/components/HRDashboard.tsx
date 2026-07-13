import React, { useState, useEffect } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { collection, doc, setDoc, updateDoc, onSnapshot, getDoc, deleteDoc } from 'firebase/firestore';
import { generateHRKeyPair, decryptFileWithHRPrivateKey, arrayBufferToBase64, verifyKeyPairCorrespondence } from '../crypto';
import { formatDate, getDocumentLabel } from '../utils';
import { Candidate, EncryptedDocument } from '../types';
import { 
  ShieldAlert, 
  Key, 
  Download, 
  Plus, 
  Users, 
  FileCheck, 
  Unlock, 
  Check, 
  X, 
  Sparkles, 
  AlertCircle, 
  CheckCircle2, 
  Search, 
  Eye, 
  FileText,
  Briefcase,
  UserCheck,
  Lock,
  User,
  ArrowRight,
  LogOut,
  Trash2,
  FileDown,
  Bus
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';

export default function HRDashboard() {
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedCandidate, setSelectedCandidate] = useState<Candidate | null>(null);
  const [candDocuments, setCandDocuments] = useState<EncryptedDocument[]>([]);
  const [activeTab, setActiveTab] = useState<'candidates' | 'settings'>('candidates');

  // Keys state
  const [publicKeyPem, setPublicKeyPem] = useState<string | null>(null);
  const [privateKeyInput, setPrivateKeyInput] = useState<string>('');
  const [isKeysGenerated, setIsKeysGenerated] = useState(false);
  const [keyMatchStatus, setKeyMatchStatus] = useState<'checking' | 'match' | 'mismatch' | 'no_private_key'>('no_private_key');

  // Verify key pair correspondence in real-time
  useEffect(() => {
    if (!publicKeyPem || !privateKeyInput) {
      setKeyMatchStatus('no_private_key');
      return;
    }

    const checkCorrespondence = async () => {
      setKeyMatchStatus('checking');
      const matches = await verifyKeyPairCorrespondence(publicKeyPem, privateKeyInput);
      setKeyMatchStatus(matches ? 'match' : 'mismatch');
    };

    checkCorrespondence();
  }, [publicKeyPem, privateKeyInput]);

  // New Candidate Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [newCandName, setNewCandName] = useState('');
  const [newCandEmail, setNewCandEmail] = useState('');
  const [newCandCpf, setNewCandCpf] = useState('');
  const [newCandRole, setNewCandRole] = useState('');
  const [newCandUsername, setNewCandUsername] = useState('');
  const [newCandPassword, setNewCandPassword] = useState('');

  // Master User Authentication State
  const [masterExists, setMasterExists] = useState<boolean | null>(null);
  const [isMasterLoggedIn, setIsMasterLoggedIn] = useState(false);
  const [masterUserField, setMasterUserField] = useState('');
  const [masterPasswordField, setMasterPasswordField] = useState('');
  const [loadingMaster, setLoadingMaster] = useState(true);

  // Check master user config & session
  useEffect(() => {
    const checkMaster = async () => {
      try {
        const docSnap = await getDoc(doc(db, 'master_config', 'active_user'));
        if (docSnap.exists()) {
          setMasterExists(true);
        } else {
          setMasterExists(false);
        }
      } catch (err) {
        console.error('Error checking master config:', err);
        setMasterExists(false);
      } finally {
        setLoadingMaster(false);
      }
    };
    checkMaster();

    const savedLogin = localStorage.getItem('master_logged_in');
    if (savedLogin === 'true') {
      setIsMasterLoggedIn(true);
    }
  }, []);

  // Decrypted document contents (stored locally in memory only, safe!)
  const [decryptedDocs, setDecryptedDocs] = useState<Record<string, { url: string; rawBase64: string }>>({});
  const [decryptingId, setDecryptingId] = useState<string | null>(null);

  // Gemini AI Analysis State
  const [aiAnalyzingId, setAiAnalyzingId] = useState<string | null>(null);
  const [aiResults, setAiResults] = useState<Record<string, any>>({});

  // Rejection reason form state
  const [rejectionDocId, setRejectionDocId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  // Deletion confirmation and loading states
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Sync candidates list in real-time
  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, 'candidates'), (snapshot) => {
      const list: Candidate[] = [];
      snapshot.forEach((docSnapshot) => {
        list.push({ id: docSnapshot.id, ...docSnapshot.data() } as Candidate);
      });
      setCandidates(list.sort((a, b) => b.createdAt - a.createdAt));
    }, (err) => {
      console.error(err);
      setError('Erro ao sincronizar lista de candidatos.');
      handleFirestoreError(err, OperationType.GET, 'candidates');
    });

    return () => unsubscribe();
  }, []);

  // Sync public key from Firestore
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, 'hr_keys', 'active_key'), (snapshot) => {
      if (snapshot.exists()) {
        setPublicKeyPem(snapshot.data().publicKeyPem);
        setIsKeysGenerated(true);
      } else {
        setPublicKeyPem(null);
        setIsKeysGenerated(false);
      }
    }, (err) => {
      console.error(err);
      handleFirestoreError(err, OperationType.GET, 'hr_keys/active_key');
    });

    // Auto load private key from local storage if exists
    const savedPrivate = localStorage.getItem('hr_private_key');
    if (savedPrivate) {
      setPrivateKeyInput(savedPrivate);
    }

    return () => unsubscribe();
  }, []);

  // Sync documents of selected candidate in real-time
  useEffect(() => {
    setShowDeleteConfirm(false);
    if (!selectedCandidate) {
      setCandDocuments([]);
      setDecryptedDocs({});
      setAiResults({});
      return;
    }

    const unsubscribe = onSnapshot(collection(db, 'documents'), (snapshot) => {
      const list: EncryptedDocument[] = [];
      snapshot.forEach((docSnapshot) => {
        const data = docSnapshot.data() as EncryptedDocument;
        if (data.candidateId === selectedCandidate.id) {
          list.push({ id: docSnapshot.id, ...data });
        }
      });
      setCandDocuments(list);
    }, (err) => {
      console.error(err);
      handleFirestoreError(err, OperationType.GET, 'documents');
    });

    return () => unsubscribe();
  }, [selectedCandidate]);

  // Auto-process unencrypted documents immediately (no key required)
  useEffect(() => {
    if (candDocuments.length === 0) return;

    candDocuments.forEach((docRecord) => {
      if (!docRecord.encryptedKey) {
        setDecryptedDocs((prev) => {
          if (prev[docRecord.id]) return prev; // already loaded

          try {
            const base64Data = docRecord.encryptedData;
            // Decode base64 to byte array safely
            const binaryString = atob(base64Data);
            const len = binaryString.length;
            const bytes = new Uint8Array(len);
            for (let i = 0; i < len; i++) {
              bytes[i] = binaryString.charCodeAt(i);
            }
            const blob = new Blob([bytes], { type: docRecord.fileType });
            const blobUrl = URL.createObjectURL(blob);
            const rawBase64 = `data:${docRecord.fileType};base64,${base64Data}`;

            return {
              ...prev,
              [docRecord.id]: { url: blobUrl, rawBase64 }
            };
          } catch (err) {
            console.error("Error auto-loading unencrypted document:", err);
            return prev;
          }
        });
      }
    });
  }, [candDocuments]);

  const handleGenerateKeys = async () => {
    setError(null);
    setSuccess(null);
    try {
      const { publicKeyPem, privateKeyPem } = await generateHRKeyPair();
      
      // Save Public Key to Firestore (E2EE)
      try {
        await setDoc(doc(db, 'hr_keys', 'active_key'), {
          publicKeyPem,
          createdAt: Date.now()
        });
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, 'hr_keys/active_key');
      }

      // Cache Private Key locally in browser (Convenient for demos)
      localStorage.setItem('hr_private_key', privateKeyPem);
      setPrivateKeyInput(privateKeyPem);
      setPublicKeyPem(publicKeyPem);
      setIsKeysGenerated(true);

      // Trigger PEM download for safety
      const blob = new Blob([privateKeyPem], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'chave_privada_rh.pem';
      link.click();
      URL.revokeObjectURL(url);

      setSuccess('Par de chaves gerado com sucesso! A chave privada foi baixada para seu computador e salva localmente no navegador.');
    } catch (err: any) {
      console.error(err);
      setError('Falha ao gerar par de chaves criptográficas.');
    }
  };

  const handleAddCandidate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanCpf = newCandCpf.replace(/\D/g, '');
    if (cleanCpf.length !== 11) {
      setError('O CPF deve conter exatamente 11 dígitos numéricos.');
      return;
    }

    if (!newCandUsername.trim() || !newCandPassword.trim()) {
      setError('O Usuário e a Senha de acesso do colaborador são obrigatórios.');
      return;
    }

    const candId = 'candidate_' + Math.random().toString(36).substring(2, 9);

    const newCandidate: Candidate = {
      id: candId,
      name: newCandName.trim(),
      email: newCandEmail.trim().toLowerCase(),
      cpf: cleanCpf,
      role: newCandRole.trim(),
      status: 'pending',
      createdAt: Date.now(),
      username: newCandUsername.trim().toLowerCase(),
      password: newCandPassword.trim()
    };

    try {
      try {
        await setDoc(doc(db, 'candidates', candId), newCandidate);
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `candidates/${candId}`);
        return;
      }
      setSuccess(`Candidato "${newCandName}" adicionado com sucesso ao fluxo de admissão! Usuário: ${newCandUsername.trim().toLowerCase()} | Senha: ${newCandPassword.trim()}`);
      setShowAddForm(false);
      setNewCandName('');
      setNewCandEmail('');
      setNewCandCpf('');
      setNewCandRole('');
      setNewCandUsername('');
      setNewCandPassword('');
    } catch (err: any) {
      console.error(err);
      setError(`Erro ao salvar candidato no banco de dados: ${err.message || err}`);
    }
  };

  const handleGenerateCreds = () => {
    if (!newCandName.trim()) {
      setError('Por favor, informe o Nome Completo do candidato primeiro para poder gerar as credenciais de acesso.');
      return;
    }
    setError(null);
    const cleanName = newCandName.trim().split(' ')[0].toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "");
    const randomNum = Math.floor(100 + Math.random() * 900);
    const generatedUser = `${cleanName}${randomNum}`;
    
    const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
    let generatedPass = '';
    for (let i = 0; i < 8; i++) {
      generatedPass += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    
    setNewCandUsername(generatedUser);
    setNewCandPassword(generatedPass);
  };

  const handleCreateMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!masterUserField.trim() || !masterPasswordField.trim()) {
      setError('Por favor, preencha todos os campos.');
      return;
    }
    try {
      await setDoc(doc(db, 'master_config', 'active_user'), {
        username: masterUserField.trim().toLowerCase(),
        password: masterPasswordField.trim(),
        createdAt: Date.now()
      });
      setSuccess('Usuário Master criado com sucesso e conectado automaticamente!');
      setMasterExists(true);
      setIsMasterLoggedIn(true);
      localStorage.setItem('master_logged_in', 'true');
    } catch (err: any) {
      console.error(err);
      setError(`Erro ao criar Usuário Master: ${err.message || err}`);
    }
  };

  const handleMasterLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    if (!masterUserField.trim() || !masterPasswordField.trim()) {
      setError('Por favor, preencha todos os campos.');
      return;
    }
    try {
      const docSnap = await getDoc(doc(db, 'master_config', 'active_user'));
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.username === masterUserField.trim().toLowerCase() && data.password === masterPasswordField.trim()) {
          setIsMasterLoggedIn(true);
          localStorage.setItem('master_logged_in', 'true');
          setSuccess('Acesso Master autenticado com sucesso!');
        } else {
          setError('Usuário ou senha Master incorretos.');
        }
      } else {
        setError('Nenhum usuário Master encontrado. Crie um novo abaixo.');
        setMasterExists(false);
      }
    } catch (err: any) {
      console.error(err);
      setError(`Erro ao realizar login Master: ${err.message || err}`);
    }
  };

  const handleMasterLogout = () => {
    setIsMasterLoggedIn(false);
    localStorage.removeItem('master_logged_in');
    setMasterUserField('');
    setMasterPasswordField('');
    setSuccess('Sessão Master finalizada.');
  };

  const handleDeleteCandidate = async (candidateId: string) => {
    setError(null);
    setSuccess(null);
    setIsDeleting(true);
    try {
      // 1. Delete all related documents of this candidate to prevent orphaned docs
      for (const docRecord of candDocuments) {
        try {
          await deleteDoc(doc(db, 'documents', docRecord.id));
        } catch (err: any) {
          console.error(`Erro ao deletar documento ${docRecord.id}:`, err);
        }
      }

      // 2. Delete the candidate document
      await deleteDoc(doc(db, 'candidates', candidateId));

      setSuccess('Candidato e todos os seus documentos associados foram excluídos com sucesso.');
      setSelectedCandidate(null);
      setShowDeleteConfirm(false);
    } catch (err: any) {
      console.error(err);
      setError(`Erro ao excluir candidato: ${err.message || err}`);
      handleFirestoreError(err, OperationType.DELETE, `candidates/${candidateId}`);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleExportPDF = (candidate: Candidate) => {
    try {
      const doc = new jsPDF();
      
      // Page size properties (A4)
      const pageHeight = doc.internal.pageSize.getHeight() || 297;
      const pageWidth = doc.internal.pageSize.getWidth() || 210;
      const marginX = 15;
      const rightX = pageWidth - marginX;

      // Header Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42); // slate-900
      doc.text('PORTAL DE ADMISSÕES • RH', marginX, 22);

      // Subtitle
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text('Resumo de Numeração e Controle de Documentos', marginX, 28);

      // Date of export
      const todayStr = new Date().toLocaleString('pt-BR');
      doc.text(`Gerado em: ${todayStr}`, rightX, 28, { align: 'right' });

      // Horizontal separator line
      doc.setDrawColor(226, 232, 240); // slate-200
      doc.setLineWidth(0.5);
      doc.line(marginX, 33, rightX, 33);

      // Candidate Information Header & Background
      let y = 40;
      doc.setFillColor(248, 250, 252); // slate-50
      doc.rect(marginX, y, pageWidth - 2 * marginX, 28, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.rect(marginX, y, pageWidth - 2 * marginX, 28, 'S');

      // Box Title
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(15, 23, 42);
      doc.text('IDENTIFICAÇÃO DO COLABORADOR', marginX + 5, y + 6);

      // Grid-like details inside the box
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(71, 85, 105); // slate-600
      
      doc.text('Nome:', marginX + 5, y + 13);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(candidate.name, marginX + 22, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text('CPF:', marginX + 5, y + 21);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      const formattedCpf = candidate.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4");
      doc.text(formattedCpf, marginX + 22, y + 21);

      // Right column inside box
      const col2X = marginX + 95;
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text('Cargo:', col2X, y + 13);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(candidate.role, col2X + 16, y + 13);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text('E-mail:', col2X, y + 21);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text(candidate.email, col2X + 16, y + 21);

      // Documents table section
      y = 78;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text('LISTAGEM E NUMERAÇÃO DE DOCUMENTOS', marginX, y);

      y += 5;
      // Dark slate header row
      doc.setFillColor(30, 41, 59); // slate-800
      doc.rect(marginX, y, pageWidth - 2 * marginX, 8, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text('Documento / Requisito', marginX + 4, y + 5.5);
      doc.text('Nº do Documento / Dados Registrados', marginX + 62, y + 5.5);
      doc.text('Status', marginX + 138, y + 5.5);
      doc.text('Data Envio', marginX + 160, y + 5.5);

      y += 8;

      const docTypes = [
        'rg', 'cpf', 'residence', 'ctps', 'photo',
        'voter_card', 'reservista', 'schooling', 'cnh', 'civil_status',
        'spouse_cpf', 'children_cpf', 'vaccine_emp', 'vaccine_child', 'bank_acc'
      ];

      docTypes.forEach((type, index) => {
        // Safe check for page break (A4 is 297mm, leave safe padding at bottom)
        if (y > 270) {
          doc.addPage();
          
          // Small running header on next pages
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(148, 163, 184);
          doc.text(`Dossiê de Admissão Digital • Colaborador: ${candidate.name} (CPF: ${formattedCpf})`, marginX, 12);
          doc.setDrawColor(241, 245, 249);
          doc.line(marginX, 14, rightX, 14);
          
          y = 22;
        }

        const docRecord = candDocuments.find(d => d.type === type);

        // Zebra striping background for high-end feel
        if (index % 2 === 0) {
          doc.setFillColor(248, 250, 252); // slate-50
          doc.rect(marginX, y, pageWidth - 2 * marginX, 9, 'F');
        } else {
          doc.setFillColor(255, 255, 255);
          doc.rect(marginX, y, pageWidth - 2 * marginX, 9, 'F');
        }

        // Thin border below row
        doc.setDrawColor(241, 245, 249); // slate-100
        doc.line(marginX, y + 9, rightX, y + 9);

        // Doc Label column
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(51, 65, 85); // slate-700
        const label = getDocumentLabel(type);
        const truncatedLabel = label.length > 32 ? label.substring(0, 30) + '...' : label;
        doc.text(truncatedLabel, marginX + 4, y + 6);

        // Metadata / Numbers / State column
        let docNumText = 'Pendente de upload';
        let dateText = '-';
        let statusText = 'Ausente';

        if (docRecord) {
          docNumText = docRecord.docNumber || 'Anexado (Sem número digitado)';
          dateText = formatDate(docRecord.uploadedAt);
          statusText = docRecord.status === 'approved'
            ? 'Aprovado'
            : docRecord.status === 'rejected'
            ? 'Rejeitado'
            : 'Pendente';
        }

        // Font & Color based on status
        doc.setFont('helvetica', 'bold');
        if (statusText === 'Aprovado') {
          doc.setTextColor(16, 124, 65); // green
        } else if (statusText === 'Rejeitado') {
          doc.setTextColor(220, 38, 38); // red
        } else if (statusText === 'Pendente') {
          doc.setTextColor(194, 120, 3); // dark amber
        } else {
          doc.setTextColor(100, 116, 139); // slate-500 for missing
        }
        doc.text(statusText, marginX + 138, y + 6);

        // Dates & Numbers
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);
        doc.text(dateText, marginX + 160, y + 6);

        // Document Number or specific data
        const maxNumLen = 45;
        const truncatedNum = docNumText.length > maxNumLen ? docNumText.substring(0, maxNumLen - 3) + '...' : docNumText;
        doc.text(truncatedNum, marginX + 62, y + 6);

        y += 9;
      });

      // Seção de Vale Transporte e Cartões no PDF
      if (y > 220) {
        doc.addPage();
        y = 22;
      } else {
        y += 8;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text('INFORMAÇÕES DE VALE TRANSPORTE E CARTÕES', marginX, y);

      y += 4;
      doc.setFillColor(248, 250, 252); // slate-50
      doc.rect(marginX, y, pageWidth - 2 * marginX, 42, 'F');
      doc.setDrawColor(226, 232, 240);
      doc.rect(marginX, y, pageWidth - 2 * marginX, 42, 'S');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text('Trajeto de Ida (Casa -> Trabalho)', marginX + 4, y + 5);
      doc.text('Trajeto de Volta (Trabalho -> Casa)', marginX + 95, y + 5);

      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + 8, rightX, y + 8);
      doc.line(marginX + 90, y, marginX + 90, y + 32); // vertical split

      // Trajetos data
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);

      // Ida
      const tIdaA = candidate.routeGoA ? `${candidate.routeGoA} (R$ ${candidate.valueGoA || '0,00'})` : 'Não informado';
      const tIdaB = candidate.routeGoB ? `${candidate.routeGoB} (R$ ${candidate.valueGoB || '0,00'})` : 'Não informado';
      const tIdaC = candidate.routeGoC ? `${candidate.routeGoC} (R$ ${candidate.valueGoC || '0,00'})` : 'Não informado';

      doc.text(`Ida A: ${tIdaA}`, marginX + 4, y + 13);
      doc.text(`Ida B: ${tIdaB}`, marginX + 4, y + 19);
      doc.text(`Ida C: ${tIdaC}`, marginX + 4, y + 25);

      // Volta
      const tVoltaA = candidate.routeReturnA ? `${candidate.routeReturnA} (R$ ${candidate.valueReturnA || '0,00'})` : 'Não informado';
      const tVoltaB = candidate.routeReturnB ? `${candidate.routeReturnB} (R$ ${candidate.valueReturnB || '0,00'})` : 'Não informado';
      const tVoltaC = candidate.routeReturnC ? `${candidate.routeReturnC} (R$ ${candidate.valueReturnC || '0,00'})` : 'Não informado';

      doc.text(`Volta A: ${tVoltaA}`, marginX + 95, y + 13);
      doc.text(`Volta B: ${tVoltaB}`, marginX + 95, y + 19);
      doc.text(`Volta C: ${tVoltaC}`, marginX + 95, y + 25);

      // Cards row at bottom of box
      doc.line(marginX, y + 32, rightX, y + 32);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(30, 41, 59);
      
      const isFuel = candidate.benefitType === 'fuel';
      doc.text(isFuel ? 'Auxílio Selecionado:' : 'Cartões Cadastrados:', marginX + 4, y + 38);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      if (isFuel) {
        const fuel = candidate.cardFuelVoucher || 'Não informado';
        doc.text(`Deseja Vale Combustível? ${fuel}`, marginX + 35, y + 38);
      } else {
        const bu = candidate.cardBilheteUnico || 'Não informado';
        const rc = candidate.cardRioCard || 'Não informado';
        const jae = candidate.cardJae || 'Não informado';
        doc.text(`Bilhete Único: ${bu}  |  RioCard: ${rc}  |  JÁE: ${jae}`, marginX + 35, y + 38);
      }

      y += 42;

      // Add a footer / signature / info block
      if (y > 255) {
        doc.addPage();
        y = 20;
      }

      y += 10;
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y, rightX, y);

      y += 6;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text('Nota: As informações contidas neste PDF são confidenciais e restritas ao departamento de Recursos Humanos.', marginX, y);
      doc.text('Este resumo foi gerado pelo sistema de pré-admissão e-ID.', marginX, y + 4);

      // Save document
      const cleanName = candidate.name.toLowerCase().replace(/[^a-z0-9]/g, '_');
      doc.save(`resumo_documentacao_${cleanName}.pdf`);
      setSuccess(`Resumo de numeração exportado com sucesso para resumo_documentacao_${cleanName}.pdf`);
    } catch (err: any) {
      console.error('Erro ao gerar PDF:', err);
      setError(`Erro ao gerar PDF do resumo: ${err.message || err}`);
    }
  };

  const handleDecryptDoc = async (document: EncryptedDocument) => {
    setError(null);
    if (!privateKeyInput) {
      setError('Por favor, informe ou gere a Chave Privada do RH para descriptografar os documentos.');
      return;
    }

    setDecryptingId(document.id);

    try {
      // Decrypt client-side using RSA private key + AES AES-GCM
      const decryptedBuffer = await decryptFileWithHRPrivateKey(
        document.encryptedData,
        document.encryptedKey,
        document.iv,
        privateKeyInput
      );

      // Convert buffer back to base64 for image sources & blob urls
      const blob = new Blob([decryptedBuffer], { type: document.fileType });
      const blobUrl = URL.createObjectURL(blob);

      // Generate raw base64 for API review assistance
      const rawBase64 = `data:${document.fileType};base64,${arrayBufferToBase64(decryptedBuffer)}`;

      setDecryptedDocs(prev => ({
        ...prev,
        [document.id]: { url: blobUrl, rawBase64 }
      }));
    } catch (err: any) {
      console.error(err);
      const isMismatch = document.publicKeyPem && publicKeyPem && document.publicKeyPem !== publicKeyPem;
      if (isMismatch) {
        setError(
          `Falha ao descriptografar o documento "${getDocumentLabel(document.type)}". ` +
          `Este arquivo foi enviado utilizando uma chave de segurança anterior (antiga). ` +
          `Você precisa carregar (colar) a Chave Privada correspondente àquela versão para poder visualizá-lo.`
        );
      } else {
        setError(
          `Falha ao descriptografar documento. Verifique se a sua chave privada é correspondente à chave pública utilizada no momento do upload. ` +
          `Importante: Chaves geradas recentemente NÃO conseguem descriptografar documentos antigos. Erro: ${err.message || err}`
        );
      }
    } finally {
      setDecryptingId(null);
    }
  };

  const analyzeWithGemini = async (document: EncryptedDocument) => {
    setError(null);
    const decrypted = decryptedDocs[document.id];
    if (!decrypted) {
      setError('Descriptografe o documento primeiro.');
      return;
    }

    setAiAnalyzingId(document.id);

    try {
      const response = await fetch('/api/gemini/verify-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          documentType: document.type,
          fileData: decrypted.rawBase64,
          fileType: document.fileType
        })
      });

      if (!response.ok) {
        throw new Error('Servidor retornou erro na validação.');
      }

      const result = await response.json();
      setAiResults(prev => ({
        ...prev,
        [document.id]: result
      }));
    } catch (err: any) {
      console.error(err);
      setError(`Erro na inteligência artificial: ${err.message}`);
    } finally {
      setAiAnalyzingId(null);
    }
  };

  const handleApproveDoc = async (document: EncryptedDocument) => {
    try {
      try {
        await updateDoc(doc(db, 'documents', document.id), {
          status: 'approved',
          rejectionReason: '',
          verifiedAt: Date.now()
        });
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `documents/${document.id}`);
      }
      setSuccess(`Documento "${getDocumentLabel(document.type)}" aprovado.`);
    } catch (err: any) {
      console.error(err);
      setError(`Erro ao aprovar documento: ${err.message || err}`);
    }
  };

  const handleRejectDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectionDocId) return;

    try {
      try {
        await updateDoc(doc(db, 'documents', rejectionDocId), {
          status: 'rejected',
          rejectionReason: rejectionReason,
          verifiedAt: Date.now()
        });
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `documents/${rejectionDocId}`);
      }
      setSuccess('Documento rejeitado e feedback enviado ao candidato.');
      setRejectionDocId(null);
      setRejectionReason('');
    } catch (err) {
      console.error(err);
      setError('Erro ao rejeitar documento.');
    }
  };

  const finalizeCandidateApproval = async (candidate: Candidate) => {
    try {
      try {
        await updateDoc(doc(db, 'candidates', candidate.id), {
          status: 'approved'
        });
      } catch (err: any) {
        handleFirestoreError(err, OperationType.WRITE, `candidates/${candidate.id}`);
      }
      setSelectedCandidate(prev => prev ? { ...prev, status: 'approved' } : null);
      setSuccess(`Candidato "${candidate.name}" teve sua admissão aprovada com sucesso!`);
    } catch (err) {
      console.error(err);
      setError('Erro ao finalizar admissão.');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved': return 'bg-emerald-100 text-emerald-800 border-emerald-200';
      case 'submitted': return 'bg-indigo-100 text-indigo-800 border-indigo-200';
      case 'rejected': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-slate-100 text-slate-700 border-slate-200';
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'approved': return 'Admitido';
      case 'submitted': return 'Dossiê Pronto';
      case 'rejected': return 'Dossiê Recusado';
      default: return 'Aguardando Arquivos';
    }
  };

  const checkAllApproved = () => {
    const requiredTypes = [
      'rg', 'cpf', 'residence', 'ctps', 'photo',
      'voter_card', 'schooling', 'vaccine_emp', 'bank_acc'
    ];
    return requiredTypes.every(type => {
      const doc = candDocuments.find(d => d.type === type);
      return doc && doc.status === 'approved';
    });
  };

  if (loadingMaster) {
    return (
      <div className="flex flex-col items-center justify-center py-24 bg-white border border-slate-200 rounded-xl shadow-sm max-w-md mx-auto my-8">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600 animate-pulse"></div>
        <p className="text-xs text-slate-500 mt-4 font-bold">Iniciando Painel de Controle Master...</p>
      </div>
    );
  }

  if (!isMasterLoggedIn) {
    return (
      <div className="max-w-md mx-auto my-8" id="master-auth-container">
        <motion.div 
          initial={{ opacity: 0, y: 15 }} 
          animate={{ opacity: 1, y: 0 }}
          className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm"
        >
          <div className="text-center mb-5">
            <div className="mx-auto w-10 h-10 bg-indigo-50 text-indigo-600 rounded-lg flex items-center justify-center mb-2.5">
              <Lock className="w-5 h-5 text-indigo-600" />
            </div>
            <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
              {masterExists ? 'Painel de RH - Acesso Master' : 'Crie a sua Conta Master'}
            </h2>
            <p className="text-slate-500 text-xs mt-1 leading-relaxed">
              {masterExists 
                ? 'Insira as credenciais de Usuário Master para gerenciar admissões e acessar os documentos criptografados.' 
                : 'Defina seu usuário e senha master para gerenciar e configurar o fluxo admissional.'}
            </p>
          </div>

          {error && (
            <div className="p-3 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600 flex items-start gap-2 mb-4">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-700 flex items-start gap-2 mb-4 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {masterExists ? (
            <form onSubmit={handleMasterLogin} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Usuário Master</label>
                <div className="relative">
                  <input
                    id="master-user-login"
                    type="text"
                    required
                    placeholder="Nome de usuário master"
                    value={masterUserField}
                    onChange={(e) => setMasterUserField(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9 font-medium"
                  />
                  <User className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Senha Master</label>
                <div className="relative">
                  <input
                    id="master-password-login"
                    type="password"
                    required
                    placeholder="••••••••"
                    value={masterPasswordField}
                    onChange={(e) => setMasterPasswordField(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9"
                  />
                  <Lock className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>

              <button
                id="master-login-btn"
                type="submit"
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2.5 rounded-lg text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-indigo-100/20"
              >
                Autenticar Painel Master
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleCreateMaster} className="space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Definir Usuário Master</label>
                <div className="relative">
                  <input
                    id="master-user-register"
                    type="text"
                    required
                    placeholder="Ex: administrador"
                    value={masterUserField}
                    onChange={(e) => setMasterUserField(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9 font-medium"
                  />
                  <User className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-750 mb-1">Definir Senha Master</label>
                <div className="relative">
                  <input
                    id="master-password-register"
                    type="password"
                    required
                    placeholder="Defina uma senha forte"
                    value={masterPasswordField}
                    onChange={(e) => setMasterPasswordField(e.target.value)}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all pl-9"
                  />
                  <Lock className="absolute left-3 top-2.5 w-3.5 h-3.5 text-slate-400" />
                </div>
              </div>

              <button
                id="master-create-btn"
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 rounded-lg text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-emerald-100/10"
              >
                Criar e Ativar Conta Master
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </form>
          )}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="space-y-5" id="hr-dashboard-container">
      {/* Header bar without E2EE config */}
      <div className="flex justify-between items-center border-b border-slate-200 pb-2.5">
        <div className="flex items-center gap-2 px-2">
          <Users className="w-4 h-4 text-indigo-600" />
          <h2 className="text-sm font-bold text-slate-850 tracking-tight">Gestão de Candidatos & Admissões</h2>
        </div>

        <button
          onClick={handleMasterLogout}
          className="mr-2 flex items-center gap-1 text-[11px] font-bold text-red-600 hover:text-red-800 bg-red-50 hover:bg-red-100/75 px-2.5 py-1 rounded transition-all cursor-pointer font-sans"
          title="Sair do Modo Master"
        >
          <LogOut className="w-3 h-3" />
          Sair Master
        </button>
      </div>

      {error && (
        <div className="p-3.5 bg-red-50 border border-red-100 rounded-lg text-xs text-red-600 flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-100 rounded-lg text-xs text-emerald-700 flex items-start gap-2">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {activeTab === 'candidates' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Candidates List Column */}
          <div className="lg:col-span-4 space-y-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-slate-100">
                <h2 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 tracking-tight">
                  <Users className="w-4 h-4 text-slate-600" />
                  Colaboradores
                </h2>
                <button
                  id="show-add-cand-btn"
                  onClick={() => setShowAddForm(!showAddForm)}
                  className="p-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-md transition-all cursor-pointer"
                  title="Novo Colaborador"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Add Candidate Form */}
              <AnimatePresence>
                {showAddForm && (
                  <motion.form 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    onSubmit={handleAddCandidate}
                    className="space-y-2 bg-slate-50 p-3 rounded-lg border border-slate-200/50 overflow-hidden"
                  >
                    <h3 className="text-[11px] font-bold text-slate-800">Registrar Pré-admissão</h3>
                    <div>
                      <input
                        id="new-cand-name"
                        type="text"
                        required
                        placeholder="Nome Completo"
                        value={newCandName}
                        onChange={(e) => setNewCandName(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs placeholder:text-slate-400"
                      />
                    </div>
                    <div>
                      <input
                        id="new-cand-email"
                        type="email"
                        required
                        placeholder="E-mail de Contato"
                        value={newCandEmail}
                        onChange={(e) => setNewCandEmail(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs placeholder:text-slate-400"
                      />
                    </div>
                    <div>
                      <input
                        id="new-cand-cpf"
                        type="text"
                        required
                        placeholder="CPF (000.000.000-00)"
                        value={newCandCpf}
                        onChange={(e) => setNewCandCpf(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs placeholder:text-slate-400"
                      />
                    </div>
                    <div>
                      <input
                        id="new-cand-role"
                        type="text"
                        required
                        placeholder="Cargo / Função"
                        value={newCandRole}
                        onChange={(e) => setNewCandRole(e.target.value)}
                        className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs placeholder:text-slate-400"
                      />
                    </div>
                    <div className="pt-2 border-t border-slate-200/60 mt-1.5">
                      <div className="flex justify-between items-center mb-1">
                        <label className="text-[10px] font-bold text-slate-750 uppercase">Acesso do Colaborador</label>
                        <button
                          type="button"
                          onClick={handleGenerateCreds}
                          className="text-[9px] font-bold text-indigo-650 hover:text-indigo-850 bg-indigo-50 hover:bg-indigo-100 px-1.5 py-0.5 rounded transition-all"
                        >
                          Gerar Credenciais
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5">
                        <input
                          id="new-cand-username"
                          type="text"
                          required
                          placeholder="Usuário"
                          value={newCandUsername}
                          onChange={(e) => setNewCandUsername(e.target.value.toLowerCase())}
                          className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs placeholder:text-slate-400 font-mono"
                        />
                        <input
                          id="new-cand-password"
                          type="text"
                          required
                          placeholder="Senha"
                          value={newCandPassword}
                          onChange={(e) => setNewCandPassword(e.target.value)}
                          className="px-2.5 py-1.5 bg-white border border-slate-200 rounded-md text-xs placeholder:text-slate-400 font-mono"
                        />
                      </div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="submit"
                        className="flex-1 bg-slate-900 hover:bg-slate-800 text-white font-bold py-1 rounded-md text-[11px] cursor-pointer"
                      >
                        Salvar
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddForm(false)}
                        className="flex-1 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-1 rounded-md text-[11px]"
                      >
                        Cancelar
                      </button>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Candidates search/list */}
              {candidates.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs font-medium">
                  Nenhum colaborador cadastrado.
                </div>
              ) : (
                <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
                  {candidates.map((cand) => (
                    <button
                      key={cand.id}
                      onClick={() => setSelectedCandidate(cand)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-all cursor-pointer flex justify-between items-center ${
                        selectedCandidate?.id === cand.id 
                          ? 'border-indigo-200 bg-indigo-50/40 shadow-sm' 
                          : 'border-slate-200/60 hover:bg-slate-50/80 bg-white shadow-sm'
                      }`}
                    >
                      <div className="space-y-0.5">
                        <h4 className="text-xs font-bold text-slate-800">{cand.name}</h4>
                        <p className="text-[10px] text-slate-500 font-medium">{cand.role}</p>
                      </div>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded border font-bold ${getStatusColor(cand.status)}`}>
                        {getStatusLabel(cand.status)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Documents Dossier Column */}
          <div className="lg:col-span-8">
            {selectedCandidate ? (
              <motion.div 
                key={selectedCandidate.id}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                className="bg-white border border-slate-200 rounded-xl p-5 md:p-6 shadow-sm space-y-4"
              >
                {/* Dossier Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-200/60">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-base font-extrabold text-slate-900 tracking-tight">{selectedCandidate.name}</h2>
                      <span className={`text-[9px] px-2 py-0.5 rounded border font-bold ${getStatusColor(selectedCandidate.status)}`}>
                        {getStatusLabel(selectedCandidate.status)}
                      </span>
                    </div>
                     <p className="text-[11px] text-slate-500 mt-0.5">
                      Dossiê de Admissão Digital • CPF: {selectedCandidate.cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")}
                      {selectedCandidate.username && (
                        <> • Usuário: <span className="font-mono font-bold bg-slate-100 text-slate-800 px-1 py-0.5 rounded border border-slate-250/50">{selectedCandidate.username}</span></>
                      )}
                      {selectedCandidate.password && (
                        <> • Senha: <span className="font-mono font-bold bg-slate-100 text-slate-800 px-1 py-0.5 rounded border border-slate-250/50">{selectedCandidate.password}</span></>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      id="export-pdf-summary-btn"
                      onClick={() => handleExportPDF(selectedCandidate)}
                      className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-100 font-bold text-[11px] px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 shadow-sm"
                      title="Salvar Resumo de Documentos em PDF"
                    >
                      <FileDown className="w-3.5 h-3.5 text-indigo-500" />
                      Resumo PDF
                    </button>

                    {!showDeleteConfirm ? (
                      <button
                        id="delete-candidate-btn"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="bg-red-50 hover:bg-red-100 text-red-600 border border-red-100 font-bold text-[11px] px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 shadow-sm shadow-red-50/50"
                        title="Excluir Colaborador"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Excluir
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 bg-red-50 border border-red-100 rounded-lg p-1">
                        <span className="text-[10px] font-bold text-red-700 px-1.5">Tem certeza?</span>
                        <button
                          id="confirm-delete-candidate-btn"
                          disabled={isDeleting}
                          onClick={() => handleDeleteCandidate(selectedCandidate.id)}
                          className="bg-red-600 hover:bg-red-700 text-white font-bold text-[10px] px-2 py-1 rounded transition-all cursor-pointer disabled:opacity-50"
                        >
                          {isDeleting ? 'Excluindo...' : 'Sim'}
                        </button>
                        <button
                          disabled={isDeleting}
                          onClick={() => setShowDeleteConfirm(false)}
                          className="bg-white border border-slate-200 text-slate-700 font-bold text-[10px] px-2 py-1 rounded hover:bg-slate-50 transition-all cursor-pointer"
                        >
                          Não
                        </button>
                      </div>
                    )}

                    {selectedCandidate.status === 'submitted' && checkAllApproved() && (
                      <button
                        id="approve-admission-btn"
                        onClick={() => finalizeCandidateApproval(selectedCandidate)}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1 shadow-sm"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Aprovar Admissão
                      </button>
                    )}
                  </div>
                </div>

                {/* Vale Transporte e Integração de Cartões (Visualização do RH) */}
                <div className="bg-slate-50 border border-slate-200/60 rounded-xl p-4.5 space-y-3">
                  <div className="flex items-center gap-2 border-b border-slate-200/50 pb-2">
                    <Bus className="w-4 h-4 text-indigo-600" />
                    <h3 className="text-xs font-bold text-slate-800 tracking-tight">Vale Transporte e Controle de Trajeto</h3>
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Ida */}
                    <div className="bg-white p-3 rounded-lg border border-slate-200/50 shadow-xs space-y-2">
                      <h4 className="text-[10px] font-bold text-indigo-700 uppercase tracking-wide flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-indigo-500"></span>
                        Ida (Casa para o Trabalho)
                      </h4>
                      <div className="space-y-1.5 text-xs text-slate-700">
                        <div className="flex justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-500 font-medium text-[10px]">Trajeto A:</span>
                          <span className="font-bold text-[11px]">{selectedCandidate.routeGoA || '-'} {selectedCandidate.valueGoA ? `(R$ ${selectedCandidate.valueGoA})` : ''}</span>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-500 font-medium text-[10px]">Trajeto B:</span>
                          <span className="font-bold text-[11px]">{selectedCandidate.routeGoB || '-'} {selectedCandidate.valueGoB ? `(R$ ${selectedCandidate.valueGoB})` : ''}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-medium text-[10px]">Trajeto C:</span>
                          <span className="font-bold text-[11px]">{selectedCandidate.routeGoC || '-'} {selectedCandidate.valueGoC ? `(R$ ${selectedCandidate.valueGoC})` : ''}</span>
                        </div>
                      </div>
                    </div>

                    {/* Volta */}
                    <div className="bg-white p-3 rounded-lg border border-slate-200/50 shadow-xs space-y-2">
                      <h4 className="text-[10px] font-bold text-emerald-700 uppercase tracking-wide flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                        Volta (Trabalho para Casa)
                      </h4>
                      <div className="space-y-1.5 text-xs text-slate-700">
                        <div className="flex justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-500 font-medium text-[10px]">Trajeto A:</span>
                          <span className="font-bold text-[11px]">{selectedCandidate.routeReturnA || '-'} {selectedCandidate.valueReturnA ? `(R$ ${selectedCandidate.valueReturnA})` : ''}</span>
                        </div>
                        <div className="flex justify-between border-b border-slate-100 pb-1">
                          <span className="text-slate-500 font-medium text-[10px]">Trajeto B:</span>
                          <span className="font-bold text-[11px]">{selectedCandidate.routeReturnB || '-'} {selectedCandidate.valueReturnB ? `(R$ ${selectedCandidate.valueReturnB})` : ''}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-medium text-[10px]">Trajeto C:</span>
                          <span className="font-bold text-[11px]">{selectedCandidate.routeReturnC || '-'} {selectedCandidate.valueReturnC ? `(R$ ${selectedCandidate.valueReturnC})` : ''}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Cartões cadastrados */}
                  <div className="bg-white p-3 rounded-lg border border-slate-200/50 shadow-xs">
                    <h4 className="text-[10px] font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5 mb-2 border-b border-slate-100 pb-1">
                      Auxílio Selecionado: <span className="text-indigo-600 normal-case">{selectedCandidate.benefitType === 'fuel' ? 'Vale Combustível' : 'Bilhetes de Passagem'}</span>
                    </h4>
                    {selectedCandidate.benefitType === 'fuel' ? (
                      <div className="text-xs">
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500">Solicitou Vale Combustível?</span>
                          <span className="font-bold text-slate-800 text-[11px]">{selectedCandidate.cardFuelVoucher || 'Não informado'}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500">Utilizará Bilhete Único?</span>
                          <span className="font-bold text-slate-800 text-[11px]">{selectedCandidate.cardBilheteUnico || 'Não informado'}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500">Utilizará RioCard?</span>
                          <span className="font-bold text-slate-800 text-[11px]">{selectedCandidate.cardRioCard || 'Não informado'}</span>
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] text-slate-500">Utilizará JÁE?</span>
                          <span className="font-bold text-slate-800 text-[11px]">{selectedCandidate.cardJae || 'Não informado'}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Checklist status */}
                <div>
                  <h3 className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">Documentos Recebidos</h3>
                  
                  <div className="space-y-3">
                    {[
                      'rg', 'cpf', 'residence', 'ctps', 'photo',
                      'voter_card', 'reservista', 'schooling', 'cnh', 'civil_status',
                      'spouse_cpf', 'children_cpf', 'vaccine_emp', 'vaccine_child', 'bank_acc'
                    ].map((type) => {
                      const docRecord = candDocuments.find(d => d.type === type);
                      const decrypted = docRecord ? decryptedDocs[docRecord.id] : null;
                      const isDecrypting = docRecord && decryptingId === docRecord.id;
                      const isAiAnalyzing = docRecord && aiAnalyzingId === docRecord.id;
                      const aiResult = docRecord ? aiResults[docRecord.id] : null;
                      const isKeyMismatchForDoc = docRecord && docRecord.publicKeyPem && publicKeyPem && docRecord.publicKeyPem !== publicKeyPem;

                      if (!docRecord) {
                        return (
                          <div key={type} className="flex items-center justify-between border border-slate-200/50 bg-slate-50/50 p-3 rounded-lg">
                            <div className="flex items-center gap-2.5">
                              <div className="p-1.5 bg-slate-200 text-slate-500 rounded-md">
                                <FileText className="w-4 h-4" />
                              </div>
                              <div>
                                <h4 className="text-[11px] font-bold text-slate-500 leading-tight">{getDocumentLabel(type)}</h4>
                                <p className="text-[10px] text-slate-400 mt-0.5">Pendente de upload pelo colaborador</p>
                              </div>
                            </div>
                            <span className="text-[10px] text-slate-400 font-bold flex items-center gap-1 font-mono uppercase">
                              <AlertCircle className="w-3.5 h-3.5 text-slate-350" /> Ausente
                            </span>
                          </div>
                        );
                      }

                      return (
                        <div key={type} className="border border-slate-200 p-3 rounded-lg space-y-3 bg-white hover:border-slate-300 transition-all shadow-sm">
                          {/* Document status header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5">
                              <div className={`p-1.5 rounded-md shrink-0 ${
                                docRecord.status === 'approved' 
                                  ? 'bg-emerald-100 text-emerald-700' 
                                  : docRecord.status === 'rejected'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-indigo-100 text-indigo-700'
                              }`}>
                                <FileCheck className="w-4 h-4" />
                              </div>
                              <div>
                                <h4 className="text-xs font-bold text-slate-900 leading-tight">{getDocumentLabel(type)}</h4>
                                <p className="text-[10px] text-slate-500 mt-0.5">
                                  Enviado: {formatDate(docRecord.uploadedAt)} • Formato: <span className="font-mono text-slate-700 font-semibold">{docRecord.fileType}</span>
                                </p>
                                {docRecord.docNumber && (
                                  <p className="text-[10px] text-slate-700 font-medium mt-1">
                                    <span className="font-semibold text-slate-500">Nº do Documento / Dados:</span> <span className="bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded font-mono text-[10px] text-slate-800">{docRecord.docNumber}</span>
                                  </p>
                                )}
                                {isKeyMismatchForDoc && (
                                  <div className="mt-1.5 p-1.5 bg-red-50 border border-red-100 text-red-800 text-[9px] rounded flex items-start gap-1 leading-snug max-w-sm">
                                    <AlertCircle className="w-3 h-3 text-red-500 shrink-0 mt-0.5" />
                                    <span>
                                      <strong>Chave Diferente:</strong> Criptografado com uma chave anterior. Use a chave correspondente da época para descriptografar.
                                    </span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {/* Decrypt triggers */}
                              {!decrypted ? (
                                <button
                                  id={`decrypt-btn-${type}`}
                                  disabled={isDecrypting || !privateKeyInput}
                                  onClick={() => handleDecryptDoc(docRecord)}
                                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 hover:border-slate-300 font-bold text-[10px] rounded transition-all flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                >
                                  <Unlock className="w-3 h-3" />
                                  {isDecrypting ? 'Lendo...' : 'Descriptografar'}
                                </button>
                              ) : (
                                <span className="bg-emerald-50 text-emerald-700 border border-emerald-100 px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1">
                                  <Check className="w-3 h-3" /> {docRecord.encryptedKey ? 'Descriptografado' : 'Pronto para Leitura'}
                                </span>
                              )}

                              {/* Status indicators */}
                              <span className={`text-[9px] px-1.5 py-0.5 rounded border font-bold uppercase tracking-wider ${
                                docRecord.status === 'approved' 
                                  ? 'bg-emerald-100/80 border-emerald-200 text-emerald-800' 
                                  : docRecord.status === 'rejected'
                                  ? 'bg-red-100/80 border-red-200 text-red-800'
                                  : 'bg-amber-100/80 border-amber-200 text-amber-800'
                              }`}>
                                {docRecord.status === 'approved' ? 'Aprovado' : docRecord.status === 'rejected' ? 'Rejeitado' : 'Pendente'}
                              </span>
                            </div>
                          </div>

                          {/* Decrypted Viewer & AI Analysis Panel */}
                          {decrypted && (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 bg-slate-50 p-3 rounded-lg border border-slate-200/60">
                              {/* Media Viewer */}
                              <div className="bg-white border border-slate-200 rounded-md p-2 flex flex-col justify-between overflow-hidden">
                                <div className="text-[10px] font-bold text-slate-400 mb-1.5 flex items-center gap-1 font-mono uppercase tracking-wide border-b border-slate-100 pb-1">
                                  <Eye className="w-3.5 h-3.5" /> Visualização
                                </div>
                                
                                {docRecord.fileType.startsWith('image/') ? (
                                  <img 
                                    id={`image-viewer-${type}`}
                                    src={decrypted.url} 
                                    alt={getDocumentLabel(type)} 
                                    className="max-h-[170px] mx-auto object-contain rounded border border-slate-100 shadow-sm"
                                  />
                                ) : (
                                  <div className="flex flex-col space-y-2 h-[220px]">
                                    <iframe 
                                      src={decrypted.url} 
                                      className="w-full h-[180px] border border-slate-200 rounded shadow-xs"
                                      title={getDocumentLabel(type)}
                                    />
                                    <div className="flex justify-between items-center bg-slate-50 p-1.5 rounded border border-slate-100">
                                      <span className="text-[10px] font-bold text-slate-500 font-mono">PDF LEGÍVEL</span>
                                      <a 
                                        id={`download-pdf-${type}`}
                                        href={decrypted.url} 
                                        download={docRecord.fileName} 
                                        className="text-[10px] text-indigo-600 hover:underline font-bold flex items-center gap-1 bg-white border border-slate-200 px-2 py-0.5 rounded shadow-sm"
                                      >
                                        <Download className="w-3 h-3" /> Baixar PDF
                                      </a>
                                    </div>
                                  </div>
                                )}
                              </div>

                              {/* AI Assistant verification panel */}
                              <div className="bg-indigo-50/30 border border-indigo-100/40 rounded-md p-2.5 flex flex-col justify-between space-y-2">
                                <div className="space-y-2">
                                  <div className="flex justify-between items-center">
                                    <span className="text-[10px] font-extrabold text-indigo-700 uppercase tracking-wider flex items-center gap-1 font-mono">
                                      <Sparkles className="w-3.5 h-3.5 text-indigo-500" /> Validador AI
                                    </span>
                                    {!aiResult && (
                                      <button
                                        id={`analyze-ai-btn-${type}`}
                                        onClick={() => analyzeWithGemini(docRecord)}
                                        disabled={isAiAnalyzing}
                                        className="bg-indigo-600 hover:bg-indigo-700 text-white px-2 py-0.5 rounded text-[9px] font-bold flex items-center gap-1 cursor-pointer transition-all disabled:opacity-50"
                                      >
                                        {isAiAnalyzing ? 'Analisando...' : 'Analisar'}
                                      </button>
                                    )}
                                  </div>

                                  {aiResult ? (
                                    <div className="space-y-1.5 text-xs">
                                      <div className="flex justify-between items-center border-b border-indigo-100/30 pb-0.5">
                                        <span className="text-slate-500 text-[10px]">Identificado:</span>
                                        <strong className="text-slate-800 text-[10px]">{aiResult.detectedType}</strong>
                                      </div>
                                      <div className="flex justify-between items-center border-b border-indigo-100/30 pb-0.5">
                                        <span className="text-slate-500 text-[10px]">Confiança da IA:</span>
                                        <span className={`font-bold px-1 py-0.5 rounded text-[9px] ${
                                          aiResult.confidence === 'Alta' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                        }`}>{aiResult.confidence}</span>
                                      </div>
                                      <div className="flex justify-between items-center border-b border-indigo-100/30 pb-0.5">
                                        <span className="text-slate-500 text-[10px]">Status da IA:</span>
                                        <span className={`font-extrabold text-[10px] ${aiResult.isValid ? 'text-emerald-700' : 'text-red-700'}`}>
                                          {aiResult.isValid ? '✓ Válido' : '✗ Rejeitado pela IA'}
                                        </span>
                                      </div>

                                      {aiResult.extractedInfo && (
                                        <div className="bg-white p-1.5 rounded border border-indigo-100/30 text-[9px] space-y-0.5 font-medium shadow-sm">
                                          <div className="text-slate-400 font-bold uppercase text-[8px] tracking-wider mb-0.5 border-b border-slate-50 pb-0.5">Dados Extraídos</div>
                                          {aiResult.extractedInfo.fullName && <div>• Nome: {aiResult.extractedInfo.fullName}</div>}
                                          {aiResult.extractedInfo.docNumber && <div>• N° Doc: {aiResult.extractedInfo.docNumber}</div>}
                                          {aiResult.extractedInfo.cpf && <div>• CPF: {aiResult.extractedInfo.cpf}</div>}
                                          {aiResult.extractedInfo.birthDate && <div>• Nasc: {aiResult.extractedInfo.birthDate}</div>}
                                        </div>
                                      )}

                                      <p className="text-[10px] text-slate-600 italic bg-white/50 p-1.5 rounded border border-indigo-50/20 leading-relaxed font-serif">
                                        "{aiResult.feedback}"
                                      </p>
                                    </div>
                                  ) : (
                                    <div className="text-center py-5 text-slate-400 text-[10px] leading-relaxed">
                                      Clique em "Analisar" para que o Gemini valide e extraia os dados essenciais.
                                    </div>
                                  )}
                                </div>

                                {/* HR action triggers for this document */}
                                <div className="mt-2.5 flex gap-2 border-t border-slate-200/50 pt-2.5">
                                  <button
                                    id={`approve-doc-${type}`}
                                    onClick={() => handleApproveDoc(docRecord)}
                                    className="flex-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-100 font-bold py-1 rounded text-[10px] transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm"
                                  >
                                    <Check className="w-3.5 h-3.5" /> Aprovar
                                  </button>
                                  <button
                                    id={`reject-doc-${type}`}
                                    onClick={() => {
                                      setRejectionDocId(docRecord.id);
                                      setRejectionReason('');
                                    }}
                                    className="flex-1 bg-red-50 hover:bg-red-100 text-red-700 border border-red-100 font-bold py-1 rounded text-[10px] transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm"
                                  >
                                    <X className="w-3.5 h-3.5" /> Rejeitar
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Back button */}
                <div className="pt-3 border-t border-slate-150">
                  <button
                    id="close-dossier-btn"
                    onClick={() => setSelectedCandidate(null)}
                    className="text-[11px] font-bold text-slate-500 hover:text-slate-700 cursor-pointer flex items-center gap-1"
                  >
                    ← Voltar para lista de colaboradores
                  </button>
                </div>
              </motion.div>
            ) : (
              <div className="bg-slate-50 border border-dashed border-slate-250 rounded-xl p-10 text-center h-full flex flex-col items-center justify-center min-h-[340px]">
                <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg mb-3 shadow-sm">
                  <Briefcase className="w-7 h-7" />
                </div>
                <h3 className="font-bold text-slate-700 text-base">Nenhum colaborador selecionado</h3>
                <p className="text-slate-500 text-xs mt-1 max-w-sm">
                  Escolha um colaborador na coluna esquerda para visualizar, descriptografar e analisar o dossiê admissional de documentos de ponta a ponta.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Rejection Modal/Form */}
      <AnimatePresence>
        {rejectionDocId && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white rounded-2xl p-6 max-w-md w-full border border-slate-100 shadow-xl space-y-4"
            >
              <h3 className="text-sm font-bold text-slate-900">Fornecer Feedback de Rejeição</h3>
              <p className="text-xs text-slate-500">
                Informe o motivo pelo qual este documento está sendo rejeitado. O candidato poderá visualizar este feedback em tempo real para reenviar o arquivo.
              </p>

              <form onSubmit={handleRejectDoc} className="space-y-4">
                <textarea
                  id="rejection-reason-input"
                  required
                  rows={4}
                  placeholder="Ex: O comprovante de residência enviado ultrapassa 90 dias de emissão. Por favor, envie uma conta recente."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-red-500/10 focus:border-red-500 transition-all"
                />

                <div className="flex gap-3 justify-end text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setRejectionDocId(null)}
                    className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
                  >
                    Cancelar
                  </button>
                  <button
                    id="confirm-reject-btn"
                    type="submit"
                    className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 cursor-pointer"
                  >
                    Confirmar Rejeição
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
