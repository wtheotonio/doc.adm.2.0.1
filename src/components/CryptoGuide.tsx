import { Shield, Key, Lock, Unlock, EyeOff } from 'lucide-react';
import { motion } from 'motion/react';

export default function CryptoGuide() {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-sm">
      <div className="flex items-center gap-2.5 mb-3">
        <div className="p-1.5 bg-emerald-50 text-emerald-700 rounded-md">
          <Shield id="shield-icon" className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-bold text-slate-900 tracking-tight">Criptografia de Ponta a Ponta (E2EE)</h3>
          <p className="text-[11px] text-slate-500">Como protegemos as suas informações confidenciais</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 mt-4">
        {/* Step 1 */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="bg-slate-50/50 p-3.5 rounded-lg border border-slate-200/50 relative"
        >
          <div className="absolute top-2.5 right-2.5 text-slate-300 font-mono text-[10px] font-bold">01</div>
          <div className="p-1.5 bg-indigo-50 text-indigo-600 rounded-md w-fit mb-2.5">
            <Key className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-bold text-slate-800 mb-1">Chaves Assimétricas</h4>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            O RH gera um par de chaves (RSA 2048). A chave pública é compartilhada no portal, enquanto a chave privada nunca sai do dispositivo do RH.
          </p>
        </motion.div>

        {/* Step 2 */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="bg-slate-50/50 p-3.5 rounded-lg border border-slate-200/50 relative"
        >
          <div className="absolute top-2.5 right-2.5 text-slate-300 font-mono text-[10px] font-bold">02</div>
          <div className="p-1.5 bg-amber-50 text-amber-600 rounded-md w-fit mb-2.5">
            <Lock className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-bold text-slate-800 mb-1">Criptografia Local</h4>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Seu navegador gera uma chave AES-256 única para cada arquivo, criptografa o documento e, em seguida, criptografa essa chave AES usando a chave pública do RH.
          </p>
        </motion.div>

        {/* Step 3 */}
        <motion.div 
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="bg-slate-50/50 p-3.5 rounded-lg border border-slate-200/50 relative"
        >
          <div className="absolute top-2.5 right-2.5 text-slate-300 font-mono text-[10px] font-bold">03</div>
          <div className="p-1.5 bg-emerald-50 text-emerald-600 rounded-md w-fit mb-2.5">
            <Unlock className="w-4 h-4" />
          </div>
          <h4 className="text-xs font-bold text-slate-800 mb-1">Acesso Exclusivo</h4>
          <p className="text-[11px] text-slate-600 leading-relaxed">
            Os dados salvos no banco são ilegíveis para nós, Google ou hackers. Somente o RH, usando a chave privada local, consegue descriptografar e visualizar o documento.
          </p>
        </motion.div>
      </div>

      <div className="mt-4 flex items-start gap-2 bg-emerald-50/60 border border-emerald-100 p-2.5 rounded-lg">
        <EyeOff className="w-3.5 h-3.5 text-emerald-600 mt-0.5 shrink-0" />
        <p className="text-[10px] text-emerald-800 leading-relaxed font-medium">
          <strong>Privacidade Garantida:</strong> Nenhum administrador de banco de dados ou servidor consegue acessar o teor dos seus documentos. O processo de descriptografia ocorre estritamente dentro do navegador da equipe de Recursos Humanos.
        </p>
      </div>
    </div>
  );
}
