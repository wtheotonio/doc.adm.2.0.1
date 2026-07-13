/**
 * Utility functions for file handling and image compression.
 */

/**
 * Compresses an image file client-side using HTML5 Canvas.
 * Keeps the file size small (under Firestore limits) while preserving readable text/details.
 */
export function compressImage(file: File, maxWidth = 1200, maxHeight = 1200, quality = 0.8): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    // If not an image, resolve with original file ArrayBuffer
    if (!file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        if (reader.result instanceof ArrayBuffer) {
          resolve(reader.result);
        } else {
          reject(new Error('Falha ao ler arquivo não-imagem.'));
        }
      };
      reader.onerror = reject;
      reader.readAsArrayBuffer(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Calculate new dimensions keeping aspect ratio
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }

        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Não foi possível obter contexto do canvas 2D.'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        // Export as JPEG with controlled quality
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Falha na compressão do canvas.'));
              return;
            }
            const blobReader = new FileReader();
            blobReader.onloadend = () => {
              if (blobReader.result instanceof ArrayBuffer) {
                resolve(blobReader.result);
              } else {
                reject(new Error('Falha ao converter blob para ArrayBuffer.'));
              }
            };
            blobReader.readAsArrayBuffer(blob);
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = reject;
      img.src = e.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/**
 * Format date nicely
 */
export function formatDate(timestamp: number): string {
  return new Date(timestamp).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

/**
 * Translate document type slug to readable Portuguese label
 */
export function getDocumentLabel(type: string): string {
  switch (type) {
    case 'rg':
      return 'RG / Documento de Identidade';
    case 'cpf':
      return 'CPF (Cadastro de Pessoa Física)';
    case 'residence':
      return 'Comprovante de Residência';
    case 'ctps':
      return 'Carteira de Trabalho (CTPS)';
    case 'photo':
      return 'Foto 3x4 (Rosto)';
    case 'voter_card':
      return 'Título de Eleitor';
    case 'reservista':
      return 'Certificado de Reservista';
    case 'schooling':
      return 'Comprovante de Escolaridade';
    case 'cnh':
      return 'CNH (Carteira Nacional de Habilitação)';
    case 'civil_status':
      return 'Certidão de Nascimento ou Casamento';
    case 'spouse_cpf':
      return 'CPF do Cônjuge';
    case 'children_cpf':
      return 'CPF dos Filhos (Menores de 14 anos)';
    case 'vaccine_emp':
      return 'Carteira de Vacinação do Funcionário';
    case 'vaccine_child':
      return 'Carteira de Vacinação dos Filhos';
    case 'bank_acc':
      return 'Número de Conta / Dados Bancários';
    case 'other':
      return 'Outros Documentos Complementares';
    default:
      return 'Documento';
  }
}
