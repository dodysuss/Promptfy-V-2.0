import React, { useState, useEffect, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { fetchPlaygroundRuns, savePlaygroundRun, registerUse } from '../lib/promptService';
import type { PlaygroundRun } from '../types';
import { cn } from '../lib/utils';
import type { Prompt } from '../types';
import Markdown from 'react-markdown';
import { 
  Play, 
  X, 
  Copy, 
  RefreshCw, 
  Sparkles, 
  Sliders, 
  Clock, 
  Cpu, 
  CheckCircle2, 
  AlertCircle,
  Braces,
  Bot
} from 'lucide-react';
import { toast } from 'react-hot-toast';

interface PlaygroundModalProps {
  isOpen: boolean;
  onClose: () => void;
  prompt: Prompt | null;
}

// Regex to detect variables in formats: {{ variable }}, { variable }, or [VARIABLE]
function extractVariables(text: string): string[] {
  if (!text) return [];
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}|\{([a-zA-Z0-9_]+)\}|\[([A-Z0-9_]+)\]/g;
  const vars = new Set<string>();
  let match;
  while ((match = regex.exec(text)) !== null) {
    const v = match[1] || match[2] || match[3];
    if (v && v.trim()) {
      vars.add(v.trim());
    }
  }
  return Array.from(vars);
}

// Substitute variable values into prompt text
function substituteVariables(text: string, values: Record<string, string>): string {
  if (!text) return '';
  let result = text;
  Object.entries(values).forEach(([key, val]) => {
    const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex1 = new RegExp(`\\{\\{\\s*${escapedKey}\\s*\\}\\}`, 'g');
    const regex2 = new RegExp(`\\{${escapedKey}\\}`, 'g');
    const regex3 = new RegExp(`\\[${escapedKey}\\]`, 'g');
    result = result.replace(regex1, val || `{{ ${key} }}`);
    result = result.replace(regex2, val || `{${key}}`);
    result = result.replace(regex3, val || `[${key}]`);
  });
  return result;
}

export function PlaygroundModal({ isOpen, onClose, prompt }: PlaygroundModalProps) {
  const [model, setModel] = useState<string>('gemini-3.6-flash');
  const [temperature, setTemperature] = useState<number>(0.7);
  const [systemInstruction, setSystemInstruction] = useState<string>('');
  const [promptText, setPromptText] = useState<string>('');
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [responseOutput, setResponseOutput] = useState<string>('');
  const [executionStats, setExecutionStats] = useState<{ timeMs?: number; model?: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [history, setHistory] = useState<Array<{ id: string; timestamp: string; response: string; prompt: string }>>([]);

  const runToHistoryItem = (run: PlaygroundRun) => ({
    id: run.id,
    timestamp: new Date(run.created_at).toLocaleString('pt-BR', {
      day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }),
    response: run.response_text || run.error_message || '',
    prompt: run.prompt_text,
  });

  // Histórico salvo no Supabase (tabela playground_runs)
  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    fetchPlaygroundRuns(prompt?.id ?? null)
      .then(runs => {
        if (!cancelled) setHistory(runs.map(runToHistoryItem));
      })
      .catch(() => {
        if (!cancelled) setHistory([]);
      });
    return () => {
      cancelled = true;
    };
  }, [prompt?.id, isOpen]);
  const [activeTab, setActiveTab] = useState<'variables' | 'compiled' | 'history'>('variables');

  // Load prompt data on select/open
  useEffect(() => {
    if (prompt) {
      setPromptText(prompt.instructions || '');
      setSystemInstruction(prompt.description || 'Você é um assistente de inteligência artificial altamente capacitado, preciso e prestativo.');
      
      const vars = extractVariables(prompt.instructions || '');
      const initialVals: Record<string, string> = {};
      vars.forEach(v => {
        initialVals[v] = '';
      });
      setVariableValues(initialVals);
    } else {
      setPromptText('');
      setSystemInstruction('Você é um assistente de IA prestativo.');
      setVariableValues({});
    }
    setResponseOutput('');
    setErrorMsg(null);
    setExecutionStats(null);
  }, [prompt, isOpen]);

  // Detected variables
  const detectedVariables = useMemo(() => {
    return extractVariables(promptText);
  }, [promptText]);

  // Compiled prompt with values substituted
  const compiledPrompt = useMemo(() => {
    return substituteVariables(promptText, variableValues);
  }, [promptText, variableValues]);

  if (!isOpen) return null;

  const handleVariableChange = (varName: string, value: string) => {
    setVariableValues(prev => ({ ...prev, [varName]: value }));
  };

  const handleExecute = async () => {
    if (!compiledPrompt.trim()) {
      toast.error('O prompt de instrução está vazio.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    setResponseOutput('');
    setExecutionStats(null);

    const startTime = Date.now();

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData.session?.access_token;

      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
        body: JSON.stringify({
          prompt: compiledPrompt,
          systemInstruction,
          model,
          temperature,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Erro ao comunicar com a API do Gemini.');
      }

      setResponseOutput(data.text);
      const timeMs = data.executionTimeMs || (Date.now() - startTime);
      setExecutionStats({ timeMs, model });

      try {
        const saved = await savePlaygroundRun({
          prompt_id: prompt?.id ?? null,
          model,
          temperature,
          system_instruction: systemInstruction || null,
          variable_values: variableValues,
          prompt_text: compiledPrompt,
          response_text: data.text,
          error_message: null,
          execution_time_ms: timeMs,
        });
        setHistory(prev => [runToHistoryItem(saved), ...prev]);
        if (prompt?.id) void registerUse(prompt.id);
      } catch {
        toast.error('A resposta chegou, mas não foi possível salvar no histórico.');
      }

      toast.success('Prompt executado com sucesso!');
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Falha na execução do Gemini.');
      toast.error('Erro ao executar o prompt.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyResponse = () => {
    if (!responseOutput) return;
    navigator.clipboard.writeText(responseOutput);
    toast.success('Resposta copiada para a área de transferência!');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1b1c19]/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
      {/* Container */}
      <div className="bg-white w-full max-w-6xl rounded-3xl border border-[#bfc9bd]/60 shadow-2xl flex flex-col max-h-[95vh] h-[900px] overflow-hidden animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#efeee9] bg-[#faf9f4] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#0f612d] text-white flex items-center justify-center font-extrabold shadow-sm">
              <Bot size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-extrabold text-[#1b1c19] tracking-tight">
                  Playground & Testes IA
                </h2>
                {prompt && (
                  <span className="text-xs font-bold text-[#0f612d] bg-[#a6f5b1]/40 px-2.5 py-0.5 rounded-lg border border-[#0f612d]/20 truncate max-w-[200px]">
                    {prompt.name}
                  </span>
                )}
              </div>
              <p className="text-xs font-medium text-[#707a6f]">
                Preencha as variáveis e execute seu prompt diretamente com os modelos do Gemini.
              </p>
            </div>
          </div>

          <button 
            onClick={onClose}
            className="text-[#707a6f] hover:text-[#1b1c19] hover:bg-[#e9e8e3] transition-all p-2 rounded-full cursor-pointer"
            type="button"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content Body Grid */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden bg-white">
          
          {/* Left Column: Controls & Variables Inputs (5 Cols) */}
          <div className="lg:col-span-5 border-r border-[#efeee9] flex flex-col h-full bg-[#faf9f4] overflow-hidden">
            
            {/* Parameters Bar */}
            <div className="p-4 border-b border-[#efeee9] bg-white space-y-3 shrink-0">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#1b1c19] flex items-center gap-1.5">
                  <Sliders size={14} className="text-[#0f612d]" /> Parâmetros do Modelo
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Model selector */}
                <div>
                  <label className="block text-[11px] font-bold text-[#707a6f] mb-1">Modelo</label>
                  <select 
                    value={model} 
                    onChange={e => setModel(e.target.value)}
                    className="w-full bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-xl px-3 py-2 text-xs font-bold text-[#1b1c19] focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] outline-none cursor-pointer"
                  >
                    <option value="gemini-3.6-flash">Gemini 3.6 Flash (Padrão)</option>
                    <option value="gemini-3.1-pro-preview">Gemini 3.1 Pro (Avançado)</option>
                  </select>
                </div>

                {/* Temperature slider */}
                <div>
                  <div className="flex justify-between text-[11px] font-bold mb-1">
                    <span className="text-[#707a6f]">Temperatura</span>
                    <span className="text-[#0f612d] font-mono">{temperature.toFixed(1)}</span>
                  </div>
                  <input 
                    type="range" 
                    min={0} 
                    max={1} 
                    step={0.1} 
                    value={temperature}
                    onChange={e => setTemperature(parseFloat(e.target.value))}
                    className="w-full accent-[#0f612d] cursor-pointer h-2 bg-[#efeee9] rounded-lg"
                  />
                </div>
              </div>

              {/* System Instruction */}
              <div>
                <label className="block text-[11px] font-bold text-[#707a6f] mb-1">Instrução do Sistema (System Prompt)</label>
                <input 
                  type="text" 
                  value={systemInstruction}
                  onChange={e => setSystemInstruction(e.target.value)}
                  placeholder="Ex: Atue como um consultor sênior..."
                  className="w-full bg-[#faf9f4] border border-[#bfc9bd]/60 rounded-xl px-3 py-1.5 text-xs text-[#1b1c19] focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] outline-none"
                />
              </div>
            </div>

            {/* Tabs for Left Column */}
            <div className="flex border-b border-[#efeee9] bg-[#f5f4ef] px-3 shrink-0">
              <button 
                type="button" 
                onClick={() => setActiveTab('variables')}
                className={cn(
                  "px-3 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-1.5 cursor-pointer",
                  activeTab === 'variables' ? "border-[#0f612d] text-[#0f612d] bg-white" : "border-transparent text-[#707a6f]"
                )}
              >
                <Braces size={13} /> Variáveis ({detectedVariables.length})
              </button>
              <button 
                type="button" 
                onClick={() => setActiveTab('compiled')}
                className={cn(
                  "px-3 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-1.5 cursor-pointer",
                  activeTab === 'compiled' ? "border-[#0f612d] text-[#0f612d] bg-white" : "border-transparent text-[#707a6f]"
                )}
              >
                <Sparkles size={13} /> Prompt Compilado
              </button>
              <button 
                type="button" 
                onClick={() => setActiveTab('history')}
                className={cn(
                  "px-3 py-2 text-xs font-bold uppercase tracking-wider border-b-2 transition-all flex items-center gap-1.5 cursor-pointer ml-auto",
                  activeTab === 'history' ? "border-[#0f612d] text-[#0f612d] bg-white" : "border-transparent text-[#707a6f]"
                )}
              >
                <Clock size={13} /> Histórico ({history.length})
              </button>
            </div>

            {/* Tab Body */}
            <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
              {activeTab === 'variables' && (
                <div>
                  {detectedVariables.length === 0 ? (
                    <div className="text-center py-10 px-4">
                      <Braces size={28} className="mx-auto text-[#707a6f] mb-2" />
                      <p className="text-xs font-bold text-[#1b1c19]">Nenhuma variável detectada no prompt</p>
                      <p className="text-[11px] text-[#707a6f] mt-1">
                        Dica: Use a sintaxe <code className="bg-[#efeee9] text-[#0f612d] px-1 py-0.5 rounded font-mono">{`{{ nome }}`}</code> no seu prompt para gerar campos de entrada automáticos!
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <p className="text-xs text-[#707a6f] font-medium">
                        Preencha os valores abaixo para que sejam substituídos automaticamente no prompt:
                      </p>
                      {detectedVariables.map((v) => (
                        <div key={v} className="bg-white p-3 rounded-2xl border border-[#bfc9bd]/60 shadow-2xs space-y-1">
                          <label className="block text-xs font-bold text-[#0f612d] font-mono flex items-center gap-1">
                            <Braces size={12} /> {`{{ ${v} }}`}
                          </label>
                          <textarea
                            rows={2}
                            value={variableValues[v] || ''}
                            onChange={(e) => handleVariableChange(v, e.target.value)}
                            placeholder={`Digite o valor para ${v}...`}
                            className="w-full bg-[#faf9f4] border border-[#bfc9bd]/40 rounded-xl p-2.5 text-xs text-[#1b1c19] placeholder:text-[#707a6f]/50 focus:bg-white focus:ring-2 focus:ring-[#0f612d]/30 focus:border-[#0f612d] outline-none resize-y"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'compiled' && (
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-[#707a6f] uppercase tracking-wider">Texto Final Enviado à IA</span>
                    <span className="text-[10px] font-mono text-[#707a6f]">{compiledPrompt.length} caracteres</span>
                  </div>
                  <div className="bg-white p-4 rounded-2xl border border-[#bfc9bd]/60 font-mono text-xs text-[#1b1c19] whitespace-pre-wrap leading-relaxed shadow-2xs max-h-[400px] overflow-y-auto">
                    {compiledPrompt || <span className="text-[#707a6f] italic">Prompt vazio...</span>}
                  </div>
                </div>
              )}

              {activeTab === 'history' && (
                <div className="space-y-3">
                  {history.length === 0 ? (
                    <p className="text-xs text-[#707a6f] text-center py-8">Nenhuma execução salva para este prompt.</p>
                  ) : (
                    history.map((item) => (
                      <div key={item.id} className="bg-white p-3 rounded-2xl border border-[#bfc9bd]/60 shadow-2xs space-y-2">
                        <div className="flex justify-between items-center text-[10px] text-[#707a6f] font-mono">
                          <span className="font-bold text-[#0f612d]">{item.timestamp}</span>
                          <button 
                            type="button" 
                            onClick={() => setResponseOutput(item.response)}
                            className="text-[#0f612d] hover:underline font-bold cursor-pointer"
                          >
                            Carregar Resposta
                          </button>
                        </div>
                        <p className="text-xs text-[#1b1c19] line-clamp-3 bg-[#faf9f4] p-2 rounded-lg font-mono">
                          {item.response}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Run Button Footer */}
            <div className="p-4 border-t border-[#efeee9] bg-white shrink-0">
              <button 
                type="button"
                disabled={isLoading}
                onClick={handleExecute}
                className="w-full bg-[#0f612d] hover:bg-[#005323] text-white py-3 px-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.98] cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <RefreshCw size={18} className="animate-spin" />
                    <span>Gerando Resposta com Gemini...</span>
                  </>
                ) : (
                  <>
                    <Play size={18} className="fill-white" />
                    <span>Executar Prompt no Gemini</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Column: AI Output Display (7 Cols) */}
          <div className="lg:col-span-7 flex flex-col h-full bg-white overflow-hidden">
            
            {/* Output Bar Header */}
            <div className="px-6 py-3 border-b border-[#efeee9] bg-[#faf9f4] flex justify-between items-center shrink-0">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[#0f612d]" />
                <span className="text-xs font-extrabold text-[#1b1c19] uppercase tracking-wider">Resposta Gerada</span>
                {executionStats && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono bg-[#a6f5b1]/40 text-[#0f612d] px-2 py-0.5 rounded-md font-bold">
                    <Clock size={11} /> {executionStats.timeMs}ms
                  </span>
                )}
              </div>

              {responseOutput && (
                <button
                  type="button"
                  onClick={handleCopyResponse}
                  className="flex items-center gap-1.5 text-xs font-bold text-[#0f612d] hover:bg-[#a6f5b1]/30 px-3 py-1.5 rounded-xl transition-all cursor-pointer"
                >
                  <Copy size={14} />
                  <span>Copiar Resposta</span>
                </button>
              )}
            </div>

            {/* Main Output Box */}
            <div className="flex-1 p-6 overflow-y-auto custom-scrollbar">
              {errorMsg && (
                <div className="bg-[#ffdad6]/60 border border-[#ba1a1a]/40 text-[#ba1a1a] p-4 rounded-2xl flex items-start gap-3">
                  <AlertCircle size={20} className="shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1">
                    <p className="font-bold">Erro de Execução:</p>
                    <p className="font-mono leading-relaxed">{errorMsg}</p>
                  </div>
                </div>
              )}

              {isLoading && (
                <div className="flex flex-col items-center justify-center h-full text-center py-20 space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#a6f5b1]/40 text-[#0f612d] flex items-center justify-center animate-bounce">
                    <Sparkles size={24} />
                  </div>
                  <div>
                    <h3 className="text-base font-extrabold text-[#1b1c19]">Processando requisição...</h3>
                    <p className="text-xs text-[#707a6f] mt-1">O Gemini está analisando suas instruções e compilando o resultado.</p>
                  </div>
                </div>
              )}

              {!isLoading && !errorMsg && !responseOutput && (
                <div className="flex flex-col items-center justify-center h-full text-center py-20 text-[#707a6f] space-y-3">
                  <Cpu size={40} className="text-[#bfc9bd]" />
                  <div>
                    <p className="text-sm font-bold text-[#1b1c19]">Pronto para Testar</p>
                    <p className="text-xs text-[#707a6f] max-w-md mt-1">
                      Preencha os valores das variáveis no painel à esquerda e clique em <strong className="text-[#0f612d]">Executar Prompt no Gemini</strong> para visualizar o resultado em tempo real.
                    </p>
                  </div>
                </div>
              )}

              {!isLoading && responseOutput && (
                <div className="prose prose-sm max-w-none text-[#1b1c19] leading-relaxed">
                  <Markdown
                    components={{
                      h1: ({node, ...props}) => <h1 className="text-2xl font-bold mt-4 mb-2 text-[#1b1c19]" {...props} />,
                      h2: ({node, ...props}) => <h2 className="text-xl font-bold mt-4 mb-2 text-[#1b1c19]" {...props} />,
                      h3: ({node, ...props}) => <h3 className="text-lg font-bold mt-3 mb-1.5 text-[#1b1c19]" {...props} />,
                      p: ({node, ...props}) => <p className="mb-4 leading-relaxed text-[#1b1c19]" {...props} />,
                      ul: ({node, ...props}) => <ul className="list-disc pl-6 mb-4 space-y-1 text-[#1b1c19]" {...props} />,
                      ol: ({node, ...props}) => <ol className="list-decimal pl-6 mb-4 space-y-1 text-[#1b1c19]" {...props} />,
                      li: ({node, ...props}) => <li className="mb-1" {...props} />,
                      code: ({node, ...props}) => <code className="bg-[#efeee9] text-[#0f612d] px-2 py-0.5 rounded-md text-xs font-mono font-semibold" {...props} />,
                      pre: ({node, ...props}) => <pre className="bg-[#1b1c19] text-[#b9ffc1] p-4 rounded-2xl mb-4 overflow-x-auto text-xs font-mono leading-relaxed" {...props} />,
                      strong: ({node, ...props}) => <strong className="font-bold text-[#1b1c19]" {...props} />
                    }}
                  >
                    {responseOutput}
                  </Markdown>
                </div>
              )}
            </div>

            {/* Footer Stats */}
            {responseOutput && (
              <div className="px-6 py-3 border-t border-[#efeee9] bg-[#faf9f4] flex justify-between items-center text-[11px] text-[#707a6f] font-mono shrink-0">
                <span className="flex items-center gap-1 text-[#0f612d] font-bold">
                  <CheckCircle2 size={13} /> Concluído com sucesso
                </span>
                <div className="flex gap-4">
                  <span>{responseOutput.length} caracteres</span>
                  <span>{responseOutput.split(/\s+/).filter(Boolean).length} palavras</span>
                </div>
              </div>
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
