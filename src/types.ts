export interface Candidate {
  id: string;
  name: string;
  email: string;
  cpf: string;
  role: string;
  status: 'pending' | 'submitted' | 'approved' | 'rejected';
  createdAt: number;
  submittedAt?: number;
  username?: string;
  password?: string;
  
  // Informações de Vale Transporte / Trajeto e Cartões
  routeGoA?: string;
  valueGoA?: string;
  routeGoB?: string;
  valueGoB?: string;
  routeGoC?: string;
  valueGoC?: string;
  
  routeReturnA?: string;
  valueReturnA?: string;
  routeReturnB?: string;
  valueReturnB?: string;
  routeReturnC?: string;
  valueReturnC?: string;
  
  cardBilheteUnico?: string;
  cardRioCard?: string;
  cardJae?: string;
  benefitType?: 'ticket' | 'fuel';
  cardFuelVoucher?: string;
}

export interface EncryptedDocument {
  id: string;
  candidateId: string;
  type: string; // 'rg' | 'cpf' | 'residence' | 'ctps' | 'photo' | 'voter_card' | 'reservista' | 'schooling' | 'cnh' | 'civil_status' | 'spouse_cpf' | 'children_cpf' | 'vaccine_emp' | 'vaccine_child' | 'bank_acc' | 'other'
  fileName: string;
  fileType: string; // mimeType e.g., 'image/png', 'application/pdf'
  encryptedData: string; // Base64 AES-encrypted payload
  encryptedKey: string; // Base64 RSA-encrypted AES key
  iv: string; // Base64 AES-GCM IV
  status: 'pending' | 'approved' | 'rejected';
  rejectionReason?: string;
  docNumber?: string;
  uploadedAt: number;
  verifiedAt?: number;
  publicKeyPem?: string; // The RSA public key PEM used to encrypt this document
}

export interface HRKey {
  publicKeyPem: string;
  createdAt: number;
}
