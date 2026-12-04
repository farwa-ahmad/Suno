import "dotenv/config";
import express from "express";
import http from "http";
import https from "https";
import path from "path";
import { fileURLToPath } from "url";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

// Local development against the real Python backend (backend/): SUNO_BACKEND_URL=http://localhost:8000 npm run dev
// Without it, this server runs the app on its own with practice calls only (as in AI Studio).
const BACKEND = (process.env.SUNO_BACKEND_URL || "").replace(/\/$/, "");

function proxyToBackend(req: express.Request, res: express.Response) {
  const target = new URL(req.originalUrl, BACKEND);
  const client = target.protocol === "https:" ? https : http;
  const upstream = client.request(
    target,
    { method: req.method, headers: { ...req.headers, host: target.host } },
    (backendRes) => {
      res.writeHead(backendRes.statusCode ?? 502, backendRes.headers);
      backendRes.pipe(res); // streams event-stream responses as they arrive
    }
  );
  upstream.on("error", (err) => {
    if (!res.headersSent) res.status(502).json({ error: `Suno backend unreachable at ${BACKEND}: ${err.message}` });
  });
  req.pipe(upstream);
}

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in environment secrets.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

async function startServer() {
  const app = express();
  if (BACKEND) {
    // Must come before the JSON body parser so request bodies are forwarded untouched.
    app.use(["/api", "/twilio", "/web", "/classic", "/healthz"], proxyToBackend);
    console.log(`Proxying /api to ${BACKEND}`);
  }
  app.use(express.json({ limit: "1mb" }));

  // Standalone preview: a local account, practice calls only.
  app.get("/api/config", (_req, res) => {
    res.json({
      auth: "dev",
      firebase: null,
      needs_passcode: false,
      simulate: true,
      twilio_ready: false,
      gemini_ready: Boolean(process.env.GEMINI_API_KEY),
      phone_number: "",
      question_timeout: 30,
    });
  });

  // Advance an active call turn with bilingual English/Urdu captions and optional dynamic AI interaction card
  app.post("/api/call/turn", async (req, res) => {
    try {
      const {
        contactName,
        contactNumber,
        mode,
        language,
        taskPrompt,
        memoryContext,
        guardrails,
        transcript,
        userAction,
      } = req.body ?? {};

      const ai = getAiClient();

      const systemInstruction = `You are the real-time call simulation and bilingual accessibility engine for Suno, a Pakistani phone-call accessibility assistant for deaf and hard-of-hearing users.
Given the current call context, you simulate the OTHER PERSON on the phone line (e.g., hospital receptionist, courier rider, utility agent, plumber, or family member in Karachi/Pakistan) AND Suno AI's spoken response when in AI Agent mode.
Rules:
1. Always provide both a natural English caption (callerMessageEn) and an accurate, natural Urdu script translation (callerMessageUr) using Pakistani Urdu phrasing.
2. If mode is 'ai', also provide aiSpokenReply showing what Suno AI politely says aloud on the phone on behalf of the user (respecting disclosure and guardrails).
3. If the other party asks a question requiring user decision, fee approval above limit, delivery instruction, meter reading/schedule input, or sharing sensitive personal info (address/CNIC), return needsInteraction = true and populate interactionCard cleanly.
4. Keep messages concise, realistic, and helpful for a live mobile caption screen.`;

      const prompt = JSON.stringify({
        contactName: contactName || "Caller",
        contactNumber: contactNumber || "+92 300 0000000",
        mode: mode || "ai",
        preferredLanguage: language || "Urdu + Eng",
        taskPrompt: taskPrompt || "",
        memoryContext: memoryContext || [],
        guardrails: guardrails || {},
        recentTranscript: Array.isArray(transcript) ? transcript.slice(-8) : [],
        latestUserAction: userAction || "Call connected. Generate the opening or next realistic turn.",
      });

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              speakerLabel: {
                type: Type.STRING,
                description: "Short label for the remote speaker, e.g., Receptionist, Rider, Zainab, Agent",
              },
              callerMessageEn: {
                type: Type.STRING,
                description: "What the remote caller says in clear English",
              },
              callerMessageUr: {
                type: Type.STRING,
                description: "Accurate Urdu script translation of what the remote caller said",
              },
              aiSpokenReply: {
                type: Type.STRING,
                description: "What Suno AI speaks aloud in response if in AI mode (empty string if user is speaking directly)",
              },
              needsInteraction: {
                type: Type.BOOLEAN,
                description: "Whether Suno pauses and shows an interactive card for user input or approval",
              },
              callCompleted: {
                type: Type.BOOLEAN,
                description: "True if the conversation goal has reached a natural conclusion",
              },
              interactionCard: {
                type: Type.OBJECT,
                properties: {
                  variant: {
                    type: Type.STRING,
                    description: "One of: choice, multi_choice_input, numeric_datetime, memory_disclosure, approval",
                  },
                  badgeText: { type: Type.STRING },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                  isUrduRtl: { type: Type.BOOLEAN },
                  options: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        label: { type: Type.STRING },
                        meta: { type: Type.STRING },
                        summary: { type: Type.STRING },
                      },
                      required: ["label", "summary"],
                    },
                  },
                  approvalDetails: {
                    type: Type.OBJECT,
                    properties: {
                      subject: { type: Type.STRING },
                      dateTime: { type: Type.STRING },
                      location: { type: Type.STRING },
                      amountLabel: { type: Type.STRING },
                      amountValue: { type: Type.STRING },
                    },
                  },
                },
              },
            },
            required: ["speakerLabel", "callerMessageEn", "callerMessageUr", "needsInteraction", "callCompleted"],
          },
        },
      });

      const text = (response.text ?? "{}").trim();
      const parsed = JSON.parse(text);
      res.json(parsed);
    } catch (error) {
      console.error("/api/call/turn error:", error);
      const message = error instanceof Error ? error.message : "Failed to advance call turn.";
      res.status(500).json({ error: message });
    }
  });

  // Translate or bilingual-format a typed user reply
  app.post("/api/call/translate", async (req, res) => {
    try {
      const { text } = req.body ?? {};
      if (!text || typeof text !== "string") {
        res.status(400).json({ error: "Missing text to translate." });
        return;
      }

      const ai = getAiClient();
      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: `Translate between English and Urdu naturally for a spoken phone call reply. Input: "${text}"`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              english: { type: Type.STRING },
              urdu: { type: Type.STRING },
            },
            required: ["english", "urdu"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error) {
      console.error("/api/call/translate error:", error);
      const message = error instanceof Error ? error.message : "Failed to translate reply.";
      res.status(500).json({ error: message });
    }
  });

  // Summarize a completed call into a structured Call Outcome
  app.post("/api/call/outcome", async (req, res) => {
    try {
      const { contactName, duration, mode, transcript } = req.body ?? {};
      const ai = getAiClient();

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: JSON.stringify({
          contactName,
          duration,
          mode,
          transcript,
        }),
        config: {
          systemInstruction:
            "Summarize this completed phone call into a structured Call Outcome for Suno. Extract confirmed commitments, any unresolved follow-up notes, and a clear status.",
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              badgeText: { type: Type.STRING, description: "e.g., Goal completed, Follow-up needed, Call ended" },
              outcomeTitle: { type: Type.STRING },
              summary: { type: Type.STRING },
              commitments: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    icon: { type: Type.STRING, description: "Material symbol icon name like event_available, payments, local_shipping, check_circle" },
                    text: { type: Type.STRING },
                  },
                  required: ["icon", "text"],
                },
              },
              followUpNote: { type: Type.STRING },
            },
            required: ["badgeText", "outcomeTitle", "summary", "commitments", "followUpNote"],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? "{}").trim());
      res.json(parsed);
    } catch (error) {
      console.error("/api/call/outcome error:", error);
      const message = error instanceof Error ? error.message : "Failed to summarize call outcome.";
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== "true",
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Suno server running on http://localhost:${PORT}`);
  });
}

startServer();
