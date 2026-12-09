import express from "express";
import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

/**
 * Rotas da API compartilhadas entre o servidor local (server.ts) e a função
 * da Vercel (api/index.ts). Os dados (prompts, pastas, histórico) não passam
 * mais por aqui: o front-end fala direto com o Supabase, protegido por RLS.
 */

function getSupabaseServerEnv() {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY;
  return url && key ? { url, key } : null;
}

/** Exige um usuário logado no Supabase (token no header Authorization). */
const requireUser: express.RequestHandler = async (req, res, next) => {
  const env = getSupabaseServerEnv();
  if (!env) {
    res.status(500).json({ error: "Supabase não configurado no servidor." });
    return;
  }

  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) {
    res.status(401).json({ error: "Faça login para usar o Playground." });
    return;
  }

  const supabase = createClient(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: "Sessão expirada. Entre novamente." });
    return;
  }
  next();
};

export function createApiRouter() {
  const router = express.Router();

  router.get("/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // Playground: executa o prompt no Gemini (só para usuários logados)
  router.post("/generate", requireUser, async (req, res) => {
    const startTime = Date.now();
    try {
      const { prompt, systemInstruction, model = "gemini-3.6-flash", temperature = 0.7 } = req.body;

      if (!prompt || typeof prompt !== "string") {
        return res.status(400).json({ error: "O campo 'prompt' é obrigatório." });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({
          error: "Chave GEMINI_API_KEY não encontrada no servidor. Adicione a chave nas variáveis de ambiente.",
        });
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });

      const config: any = {
        temperature: Number(temperature),
      };

      if (systemInstruction && typeof systemInstruction === "string" && systemInstruction.trim() !== "") {
        config.systemInstruction = systemInstruction.trim();
      }

      const response = await ai.models.generateContent({
        model: model || "gemini-3.6-flash",
        contents: prompt,
        config,
      });

      const text = response.text || "Nenhuma resposta gerada pelo modelo.";
      return res.json({
        text,
        executionTimeMs: Date.now() - startTime,
        model,
      });
    } catch (error: any) {
      console.error("Erro ao gerar conteúdo no Gemini:", error);
      return res.status(500).json({
        error: error?.message || "Erro interno ao processar a requisição no Gemini.",
        executionTimeMs: Date.now() - startTime,
      });
    }
  });

  return router;
}
