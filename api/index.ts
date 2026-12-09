import express from "express";
import { createApiRouter } from "../server/routes";

const app = express();

app.use(express.json({ limit: "10mb" }));
app.use("/api", createApiRouter());

export default app;
