import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI;

let isConnected = false;

export async function connectToDatabase() {
  if (!MONGODB_URI) {
    return { connected: false, message: 'MONGODB_URI não configurado no ambiente.' };
  }

  if (isConnected && mongoose.connection.readyState === 1) {
    return { connected: true, message: 'Conectado ao MongoDB.' };
  }

  try {
    await mongoose.connect(MONGODB_URI, {
      bufferCommands: false,
    });
    isConnected = true;
    console.log('✅ MongoDB conectado com sucesso.');
    await seedInitialDataIfEmpty();
    return { connected: true, message: 'MongoDB conectado com sucesso!' };
  } catch (error: any) {
    console.error('❌ Erro ao conectar com MongoDB:', error.message);
    return { connected: false, message: `Erro de conexão MongoDB: ${error.message}` };
  }
}

// Schemas & Models
const PromptSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  user_id: { type: String, default: 'mock-user' },
  name: { type: String, required: true },
  description: { type: String, default: '' },
  instructions: { type: String, required: true },
  folder_id: { type: String, default: null },
  category: { type: String, default: null },
  tags: { type: [String], default: [] },
  is_favorite: { type: Boolean, default: false },
  created_at: { type: String, default: () => new Date().toISOString() },
  updated_at: { type: String, default: () => new Date().toISOString() },
});

const FolderSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  user_id: { type: String, default: 'mock-user' },
  name: { type: String, required: true },
  created_at: { type: String, default: () => new Date().toISOString() },
});

export const MongoPrompt = mongoose.models.Prompt || mongoose.model('Prompt', PromptSchema);
export const MongoFolder = mongoose.models.Folder || mongoose.model('Folder', FolderSchema);

async function seedInitialDataIfEmpty() {
  try {
    const promptCount = await MongoPrompt.countDocuments();
    if (promptCount === 0) {
      console.log('🌱 Semeando dados iniciais no MongoDB...');
      await MongoFolder.create([
        { id: 'f1', user_id: 'mock-user', name: 'Marketing', created_at: new Date().toISOString() },
        { id: 'f2', user_id: 'mock-user', name: 'Desenvolvimento', created_at: new Date().toISOString() },
      ]);

      await MongoPrompt.create([
        {
          id: 'p1',
          user_id: 'mock-user',
          name: 'Brand Ambassador Program Design',
          description: 'Framework abrangente para lançamento de programa de embaixadores B2B SaaS e defensores de marca.',
          instructions: `### 🎭 Persona / Papel do Agente\nAtue como um Especialista Sênior em Marketing de Comunidade com ampla experiência no setor B2B SaaS.\n\n### 🎯 Objetivo Principal\nCrie uma proposta detalhada para um novo Programa de Embaixadores de Marca para a empresa {{ nome_empresa }}, atuante no nicho de {{ nicho_empresa }}.\n\n### ⚠️ Restrições e Regras Negativas\n- Mantenha tom profissional, estratégico e altamente orientado a dados.\n- Limite as sugestões de incentivos a modelos escaláveis de baixo custo inicial.\n\n### 📦 Formato de Saída Esperado\nEstruture em Markdown com os tópicos:\n1. **Objetivos SMART** (3 a 5 objetivos claros)\n2. **Perfil do Embaixador Ideal (ICP)**\n3. **Estrutura de Incentivos & Gamificação**\n4. **Métricas de Sucesso (KPIs de ROI)**\n5. **Cronograma Go-To-Market de 4 semanas**`,
          folder_id: 'f1',
          category: 'Marketing',
          tags: ['Gemini', 'B2B'],
          is_favorite: true,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        },
        {
          id: 'p2',
          user_id: 'mock-user',
          name: 'Analista de Código & Review Refactoring',
          description: 'Especialista em auditoria de código TypeScript, arquitetura limpa, segurança e otimização de performance.',
          instructions: `### 🎭 Persona / Papel do Agente\nAtue como um Engenheiro de Software Staff / Arquiteto de Soluções TypeScript especialista em Clean Code.\n\n### 🎯 Objetivo Principal\nAnalise o trecho de código abaixo e proponha um refactoring focado em legibilidade, desacoplamento e performance.\n\n### 📥 Dados de Entrada & Parâmetros\nLinguagem: {{ linguagem }}\nCódigo para análise:\n\`\`\`\n{{ codigo_fonte }}\n\`\`\`\n\n### 📦 Formato de Saída Esperado\nForneça:\n1. **Diagnóstico de Debitos Técnicos** (Pontos de atenção)\n2. **Código Refatorado** (Completo e pronto para produção)\n3. **Explicação das Mudanças Arquiteturais**`,
          folder_id: 'f2',
          category: 'Desenvolvimento',
          tags: ['TypeScript', 'CodeReview'],
          is_favorite: false,
          created_at: new Date(Date.now() - 86400000 * 1).toISOString(),
          updated_at: new Date(Date.now() - 86400000 * 1).toISOString(),
        }
      ]);
      console.log('✅ Dados iniciais gravados no MongoDB Atlas!');
    }
  } catch (err) {
    console.error('Erro ao semear dados no MongoDB:', err);
  }
}
