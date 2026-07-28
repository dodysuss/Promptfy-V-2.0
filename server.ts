import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { connectToDatabase, MongoPrompt, MongoFolder } from "./server/mongodb";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "10mb" }));

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", timestamp: new Date().toISOString() });
  });

  // MongoDB Status & Connection endpoint
  app.get("/api/mongodb/status", async (_req, res) => {
    const mongoResult = await connectToDatabase();
    res.json({
      configured: Boolean(process.env.MONGODB_URI),
      connected: mongoResult.connected,
      message: mongoResult.message,
    });
  });

  // MongoDB Prompts Endpoints
  app.get("/api/prompts", async (_req, res) => {
    try {
      const conn = await connectToDatabase();
      if (!conn.connected) {
        return res.status(503).json({ error: "MongoDB não conectado.", message: conn.message });
      }
      const prompts = await MongoPrompt.find().sort({ updated_at: -1 }).exec();
      res.json(prompts);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/prompts", async (req, res) => {
    try {
      const conn = await connectToDatabase();
      if (!conn.connected) {
        return res.status(503).json({ error: "MongoDB não conectado.", message: conn.message });
      }
      const promptData = req.body;
      if (!promptData.id) {
        promptData.id = "p_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6);
      }
      promptData.updated_at = new Date().toISOString();

      const updated = await MongoPrompt.findOneAndUpdate(
        { id: promptData.id } as any,
        promptData,
        { upsert: true, new: true }
      );
      res.json(updated);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete("/api/prompts/:id", async (req, res) => {
    try {
      const conn = await connectToDatabase();
      if (!conn.connected) {
        return res.status(503).json({ error: "MongoDB não conectado.", message: conn.message });
      }
      await MongoPrompt.deleteOne({ id: req.params.id } as any);
      res.json({ success: true, id: req.params.id });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // MongoDB Folders Endpoints
  app.get("/api/folders", async (_req, res) => {
    try {
      const conn = await connectToDatabase();
      if (!conn.connected) {
        return res.status(503).json({ error: "MongoDB não conectado.", message: conn.message });
      }
      const folders = await MongoFolder.find().sort({ name: 1 }).exec();
      res.json(folders);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post("/api/folders", async (req, res) => {
    try {
      const conn = await connectToDatabase();
      if (!conn.connected) {
        return res.status(503).json({ error: "MongoDB não conectado.", message: conn.message });
      }
      const { name } = req.body;
      const folderId = "f_" + Date.now() + "_" + Math.random().toString(36).substring(2, 6);
      const newFolder = await MongoFolder.create({
        id: folderId,
        name,
        user_id: "mock-user",
        created_at: new Date().toISOString(),
      });
      res.json(newFolder);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Playground execution endpoint using @google/genai SDK
  app.post("/api/generate", async (req, res) => {
    const startTime = Date.now();
    try {
      const { prompt, systemInstruction, model = "gemini-3.6-flash", temperature = 0.7 } = req.body;

      if (!prompt || typeof prompt !== "string") {
        return res.status(400).json({ error: "O campo 'prompt' é obrigatório." });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(400).json({
          error: "Chave GEMINI_API_KEY não encontrada no servidor. Adicione a chave nas variáveis do ambiente (.env)."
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
      const executionTimeMs = Date.now() - startTime;

      return res.json({
        text,
        executionTimeMs,
        model,
      });
    } catch (error: any) {
      console.error("Erro ao gerar conteúdo no Gemini:", error);
      const executionTimeMs = Date.now() - startTime;
      return res.status(500).json({
        error: error?.message || "Erro interno ao processar a requisição no Gemini.",
        executionTimeMs,
      });
    }
  });

  // Vite middleware setup for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
