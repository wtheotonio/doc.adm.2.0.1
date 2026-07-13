import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

// Increase limits for processing base64 image data
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ limit: "15mb", extended: true }));

// Initialize Gemini SDK securely
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// Gemini AI verification endpoint for decrypted documents
app.post("/api/gemini/verify-document", async (req, res) => {
  try {
    const { documentType, fileData, fileType } = req.body;

    if (!fileData) {
      return res.status(400).json({ error: "O conteúdo do arquivo é obrigatório para validação." });
    }

    // Determine content part
    let contentPart;
    if (fileType && fileType.startsWith("image/")) {
      contentPart = {
        inlineData: {
          mimeType: fileType,
          data: fileData.split(",")[1] || fileData // Extract base64 part
        }
      };
    } else {
      // PDF or text
      contentPart = {
        text: `Este é o conteúdo de texto extraído do documento ou metadados de suporte: ${fileData.substring(0, 5000)}`
      };
    }

    const systemPrompt = `Você é um Assistente de RH especialista em admissão de funcionários brasileiros.
Seu trabalho é analisar o documento fornecido pelo usuário e verificar se ele é válido, está legível e condiz com o tipo de documento solicitado (${documentType}).
Por favor, verifique se as informações essenciais estão presentes.
Os tipos de documentos aceitos são:
- 'rg' ou 'cnh' (Documento de Identidade: deve conter Nome Completo, Número do Documento, Data de Nascimento e Opcionalmente CPF).
- 'cpf' (Cadastro de Pessoa Física: número válido do CPF e nome).
- 'residence' (Comprovante de residência: deve ser uma conta de consumo de até 90 dias com endereço visível).
- 'ctps' (Carteira de Trabalho: dados do trabalhador).
- 'photo' (Foto 3x4: foto nítida de rosto).

Retorne uma análise em português no formato JSON especificado.`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: [
        { text: systemPrompt },
        contentPart,
        { text: `Por favor, analise este arquivo para a categoria de admissão: ${documentType}` }
      ],
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isValid: { 
              type: Type.BOOLEAN, 
              description: "Indica se o documento é válido para admissão." 
            },
            detectedType: { 
              type: Type.STRING, 
              description: "Tipo de documento detectado (ex: RG, CNH, CPF, Comprovante de Residência, Foto, Desconhecido)." 
            },
            confidence: { 
              type: Type.STRING, 
              description: "Grau de confiança da análise: 'Alta', 'Média' ou 'Baixa'." 
            },
            extractedInfo: {
              type: Type.OBJECT,
              properties: {
                fullName: { type: Type.STRING, description: "Nome completo extraído do documento se visível." },
                docNumber: { type: Type.STRING, description: "Número de identificação (RG, CNH, etc) se visível." },
                birthDate: { type: Type.STRING, description: "Data de nascimento se visível." },
                cpf: { type: Type.STRING, description: "Número de CPF se visível." },
                issueDate: { type: Type.STRING, description: "Data de emissão do documento se visível." }
              }
            },
            feedback: { 
              type: Type.STRING, 
              description: "Explicação em português detalhando por que o documento é válido ou por que precisa ser reenviado." 
            }
          },
          required: ["isValid", "detectedType", "confidence", "feedback"]
        }
      }
    });

    const resultText = response.text || "{}";
    res.json(JSON.parse(resultText.trim()));
  } catch (error: any) {
    console.error("Erro na análise do Gemini:", error);
    res.status(500).json({ 
      error: "Falha na análise inteligente do documento.", 
      details: error.message 
    });
  }
});

// Configure Vite or Static Serve
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on port ${PORT}`);
  });
}

startServer();
