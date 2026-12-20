import "dotenv/config";
import express from "express";
import mongoose from "mongoose";
import { generateText } from "ai";
import { google } from "@ai-sdk/google";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MAX_PROMPT_LENGTH = 6000;

// The list is intentionally controlled on the server so clients cannot
// send arbitrary model IDs to the Gemini provider.
export const GEMINI_MODELS = [
  {
    id: "gemini-3.8-flash",
    name: "Gemini 3.8 Flash",
    description: "Balanced speed and capability",
  },
  {
    id: "gemini-3.6-flash",
    name: "Gemini 3.6 Flash",
    description: "Balanced speed and multimodal capability",
  },
  {
    id: "gemini-3.5-flash-lite",
    name: "Gemini 3.5 Flash-Lite",
    description: "Fast responses for simple tasks",
  },
];

const DEFAULT_MODEL = "gemini-3.5-flash-lite";

// System Prompt: gives the chatbot a clear role and response guidelines.
const SYSTEM_PROMPT = `You are a friendly and reliable study and coding assistant.
Your role is to help university students understand concepts and solve learning problems.

Guidelines:
- Explain difficult ideas in clear, beginner-friendly language.
- For programming questions, provide correct, practical examples and explain the important parts.
- Break complicated tasks into logical steps.
- Use headings, lists, and code blocks when they make an answer easier to understand.
- Use the previous conversation to maintain context and avoid asking for information the user already provided.
- Be respectful, patient, and honest. Never claim that you ran code, checked a live website, or performed an action unless you actually did so.
- If a question is outside study or technology, still respond helpfully and briefly.`;

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));
app.use(express.static(path.join(__dirname, "public")));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(express.json({ limit: "1mb" }));

const chatSchema = new mongoose.Schema(
  {
    user_prompt: {
      type: String,
      required: true,
      trim: true,
      maxlength: MAX_PROMPT_LENGTH,
    },
    ai_response: {
      type: String,
      required: true,
      trim: true,
    },
    model: {
      type: String,
      default: DEFAULT_MODEL,
    },
  },
  { timestamps: true }
);

const Chat = mongoose.models.Chat || mongoose.model("Chat", chatSchema);

// Reuse the connection while the local server or a warm Vercel function runs.
let connectionPromise;

async function connectToDatabase() {
  if (mongoose.connection.readyState === 1) return;

  if (!process.env.MONGO_URI) {
    throw new Error("MONGO_URI_MISSING");
  }

  if (mongoose.connection.readyState === 2 && connectionPromise) {
    await connectionPromise;
    return;
  }

  connectionPromise = mongoose
    .connect(process.env.MONGO_URI, {
      serverSelectionTimeoutMS: 10000,
    })
    .catch((error) => {
      connectionPromise = undefined;
      throw error;
    });

  await connectionPromise;
}

function isJsonRequest(req) {
  return req.xhr || req.get("accept")?.includes("application/json");
}

function getPublicError(error) {
  if (error.message === "MONGO_URI_MISSING") {
    return "MongoDB is not configured. Add MONGO_URI to your .env file.";
  }

  if (error.message === "GOOGLE_API_KEY_MISSING") {
    return "Gemini is not configured. Add GOOGLE_GENERATIVE_AI_API_KEY to your .env file.";
  }

  return "The assistant could not complete this request. Check your database connection, Gemini API key, and selected model, then try again.";
}

function renderHome(res, chats, selectedModel = DEFAULT_MODEL, pageError = "") {
  res.render("home", {
    chats,
    models: GEMINI_MODELS,
    selectedModel,
    pageError,
    databaseReady: !pageError,
  });
}

app.get("/healthz", (req, res) => {
  res.json({ status: "ok" });
});

app.get("/", async (req, res) => {
  try {
    await connectToDatabase();
    const chats = await Chat.find().sort({ createdAt: 1, _id: 1 }).lean();
    renderHome(res, chats);
  } catch (error) {
    console.error("Unable to load chat history:", error);
    renderHome(
      res,
      [],
      DEFAULT_MODEL,
      getPublicError(error)
    );
  }
});

app.post("/new", async (req, res) => {
  const prompt = typeof req.body.prompt === "string" ? req.body.prompt.trim() : "";
  const selectedModel = typeof req.body.model === "string" ? req.body.model : DEFAULT_MODEL;

  if (!prompt) {
    return res.status(400).json({ error: "Write a message before sending it." });
  }

  if (prompt.length > MAX_PROMPT_LENGTH) {
    return res.status(400).json({
      error: `Your message is too long. Keep it under ${MAX_PROMPT_LENGTH.toLocaleString()} characters.`,
    });
  }

  if (!GEMINI_MODELS.some((model) => model.id === selectedModel)) {
    return res.status(400).json({ error: "Please choose a valid Gemini model." });
  }

  try {
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      throw new Error("GOOGLE_API_KEY_MISSING");
    }

    await connectToDatabase();

    // Conversation Memory: retrieve saved turns in chronological order and
    // convert each stored pair into the message format expected by AI SDK.
    const previousChats = await Chat.find()
      .sort({ createdAt: 1, _id: 1 })
      .select("user_prompt ai_response")
      .lean();

    const messages = previousChats.flatMap((chat) => {
      const turn = [{ role: "user", content: chat.user_prompt }];
      if (chat.ai_response) {
        turn.push({ role: "assistant", content: chat.ai_response });
      }
      return turn;
    });

    messages.push({ role: "user", content: prompt });

    const { text } = await generateText({
      model: google(selectedModel),
      instructions: SYSTEM_PROMPT,
      messages,
    });

    if (!text?.trim()) {
      throw new Error("EMPTY_MODEL_RESPONSE");
    }

    const savedChat = await Chat.create({
      user_prompt: prompt,
      ai_response: text,
      model: selectedModel,
    });

    if (isJsonRequest(req)) {
      return res.status(201).json({
        chat: {
          _id: savedChat._id,
          user_prompt: savedChat.user_prompt,
          ai_response: savedChat.ai_response,
          model: savedChat.model,
          createdAt: savedChat.createdAt,
        },
      });
    }

    return res.redirect(303, "/");
  } catch (error) {
    console.error("Chat generation failed:", error);
    const message = getPublicError(error);

    if (isJsonRequest(req)) {
      return res.status(500).json({ error: message });
    }

    return res.status(500).send(message);
  }
});

app.post("/clear", async (req, res) => {
  try {
    await connectToDatabase();
    await Chat.deleteMany({});

    if (isJsonRequest(req)) {
      return res.json({ success: true });
    }

    return res.redirect(303, "/");
  } catch (error) {
    console.error("Unable to clear chat history:", error);
    const message = getPublicError(error);

    if (isJsonRequest(req)) {
      return res.status(500).json({ error: message });
    }

    return res.status(500).send(message);
  }
});

app.use((req, res) => {
  res.status(404).send("Page not found.");
});

// Vercel detects this Express app and runs it as a Function. Locally, the
// same file starts a normal Express server with `npm run dev` or `npm start`.
if (process.env.NODE_ENV !== "production" && process.env.VERCEL !== "1") {
  app.listen(PORT, () => {
    console.log(`Chat app is running at http://localhost:${PORT}`);
  });
}

export default app;
