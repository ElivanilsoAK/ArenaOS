import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import { GoogleGenAI } from '@google/genai';
import { createServer as createViteServer } from 'vite';

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const MODEL_NAME = 'gemini-2.5-flash-image';
const MAX_IMAGE_BYTES = 1_500_000; // 1.5 MB decoded safety cap

type NormalizedSportKey = 'table_tennis' | 'billiards' | 'eafc';

interface UniformPromptSpec {
  id: string;
  label: string;
  promptDescription: string;
}

const UNIFORM_CATALOG: Record<string, UniformPromptSpec> = {
  vermelho_cinetico: {
    id: 'vermelho_cinetico',
    label: 'Vermelho Cinético',
    promptDescription:
      'vibrant kinetic vermilion-red (#FF4D2A) professional athletic uniform with matte obsidian black collar and subtle geometric seam trim',
  },
  branco_editorial: {
    id: 'branco_editorial',
    label: 'Branco Editorial',
    promptDescription:
      'crisp warm alabaster-white (#F4EFE6) professional athletic uniform with matte obsidian black collar trim and subtle champagne-bronze accent piping',
  },
  dourado_bronze: {
    id: 'dourado_bronze',
    label: 'Dourado Bronze',
    promptDescription:
      'rich champagne bronze-gold (#D9A773) professional athletic uniform with matte obsidian dark charcoal shoulder panels',
  },
  grafite_obsidiana: {
    id: 'grafite_obsidiana',
    label: 'Grafite Obsidiana',
    promptDescription:
      'sleek matte obsidian-graphite charcoal (#2A282D) professional athletic uniform with fine kinetic vermilion shoulder piping and textured breathable fabric',
  },
  laranja_solar: {
    id: 'laranja_solar',
    label: 'Laranja Solar',
    promptDescription:
      'energetic warm solar-orange professional athletic uniform with dark charcoal athletic side panels and clean modern tailoring',
  },
  bordo_carmesim: {
    id: 'bordo_carmesim',
    label: 'Bordô Carmesim',
    promptDescription:
      'deep crimson-burgundy (#E11D48) professional athletic uniform with dark obsidian collar and subtle tonal athletic pattern',
  },
  cobre_metalico: {
    id: 'cobre_metalico',
    label: 'Cobre Metálico',
    promptDescription:
      'burnished metallic-copper professional athletic uniform with matte black collar and crisp performance fabric texture',
  },
  prata_titanio: {
    id: 'prata_titanio',
    label: 'Prata Titânio',
    promptDescription:
      'refined titanium-silver cool light grey professional athletic uniform with matte obsidian black collar trim and crisp woven texture',
  },
};

const SPORT_PROMPT_INSTRUCTIONS: Record<NormalizedSportKey, string> = {
  table_tennis:
    'The athlete is wearing a short-sleeve professional tournament table tennis jersey in the specified uniform color, holding an official table tennis racket/paddle (classic red and black rubber surface, wooden handle) in an athletic ready stance near chest height.',
  billiards:
    'The athlete is wearing a sharp competitive billiards polo shirt with a tailored tournament vest in the specified uniform color, holding a sleek wooden billiards/snooker cue stick angled diagonally across the torso in a focused, poised championship stance.',
  eafc:
    'The athlete is wearing a modern pro e-sports tournament jersey in the specified uniform color, holding a matte-black competitive gaming controller comfortably in front of them in a confident championship portrait pose.',
};

function normalizeSportKey(raw: unknown): NormalizedSportKey {
  if (typeof raw !== 'string') return 'table_tennis';
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'billiards' || cleaned === 'sinuca') return 'billiards';
  if (cleaned === 'ea-fc' || cleaned === 'eafc' || cleaned === 'fifa') return 'eafc';
  return 'table_tennis';
}

function parseValidatedImageDataUrl(
  raw: unknown
): { mimeType: string; base64Data: string } | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(trimmed);
  if (!match) return null;

  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const base64Data = match[2].replace(/\s+/g, '');
  if (!base64Data) return null;

  const approxBytes = Math.floor((base64Data.length * 3) / 4);
  if (approxBytes < 64 || approxBytes > MAX_IMAGE_BYTES) {
    return null;
  }

  return { mimeType, base64Data };
}

function buildEditorialPortraitPrompt(
  sportKey: NormalizedSportKey,
  uniformSpec: UniformPromptSpec
): string {
  const sportDirective = SPORT_PROMPT_INSTRUCTIONS[sportKey];
  return [
    'Create a high-end sports magazine editorial athlete portrait based strictly on the person in the reference photo.',
    'IDENTITY PRESERVATION: Faithfully preserve the exact face, facial structure, eyes, nose, mouth, skin tone, hair, facial hair, glasses (if present), age, and natural likeness of the person from the reference photo. Keep them immediately recognizable as the exact same person.',
    `UNIFORM: Dress the person in a ${uniformSpec.promptDescription}. No text, no letters, no numbers, no brand logos, and no watermarks anywhere on the jersey or image.`,
    `POSE & EQUIPMENT: ${sportDirective}`,
    'LIGHTING & BACKDROP: Dramatic dark obsidian arena studio background (#0D0D0F deep matte black) with soft warm architectural rim lighting along the shoulders and hair, subtle bronze/vermilion arena bokeh far in the background, crisp key light illuminating the face clearly.',
    'COMPOSITION: Square 1:1 upper-body portrait centered cleanly for an official tournament athlete trading card, realistic DSLR 85mm f/1.8 lens look, natural skin texture, ultra-sharp focus on the eyes, zero text overlays or borders.',
  ].join('\n');
}

// Lightweight per-IP rate limiter to prevent burst abuse on image generation
const rateBucket = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 12;

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = rateBucket.get(ip);
  if (!entry || now > entry.resetAt) {
    rateBucket.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return false;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQUESTS) {
    return true;
  }
  entry.count += 1;
  return false;
}

function getConfiguredApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  if (!key || key === 'MY_GEMINI_API_KEY') return null;
  return key;
}

function extractStatusCode(err: unknown): number {
  if (typeof err === 'object' && err !== null) {
    if ('status' in err && typeof (err as { status?: unknown }).status === 'number') {
      return (err as { status: number }).status;
    }
    if ('code' in err && typeof (err as { code?: unknown }).code === 'number') {
      return (err as { code: number }).code;
    }
  }
  return 0;
}

async function generatePortraitWithRetry(
  ai: GoogleGenAI,
  mimeType: string,
  base64Data: string,
  prompt: string
) {
  const callOnce = () =>
    ai.models.generateContent({
      model: MODEL_NAME,
      contents: [
        {
          inlineData: {
            data: base64Data,
            mimeType,
          },
        },
        {
          text: prompt,
        },
      ],
      config: {
        responseModalities: ['IMAGE'],
      },
    });

  try {
    return await callOnce();
  } catch (err) {
    const status = extractStatusCode(err);
    const isTransient = status === 503 || status === 502 || status === 500 || status === 0;
    if (!isTransient) throw err;
    await new Promise((resolve) => setTimeout(resolve, 900));
    return await callOnce();
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  app.use('/api', express.json({ limit: '2mb' }));

  app.post('/api/ai/athlete-portrait', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        ok: false,
        code: 'QUOTA',
        message:
          'Muitas criações em sequência. Aguarde alguns instantes e tente novamente, ou mantenha a foto original.',
      });
      return;
    }

    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      res.status(503).json({
        ok: false,
        code: 'UNAVAILABLE',
        message:
          'O estúdio de retratos não está disponível no momento. Você pode manter a foto original normalmente.',
      });
      return;
    }

    const body = (req.body ?? {}) as {
      imageDataUrl?: unknown;
      sportId?: unknown;
      uniformColorId?: unknown;
    };

    const parsedImage = parseValidatedImageDataUrl(body.imageDataUrl);
    if (!parsedImage) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_IMAGE',
        message:
          'Não foi possível ler esta imagem. Escolha outra foto ou mantenha a foto original.',
      });
      return;
    }

    const sportKey = normalizeSportKey(body.sportId);
    const requestedColorId =
      typeof body.uniformColorId === 'string' ? body.uniformColorId.trim() : '';
    const uniformSpec =
      UNIFORM_CATALOG[requestedColorId] ?? UNIFORM_CATALOG.vermelho_cinetico;

    const prompt = buildEditorialPortraitPrompt(sportKey, uniformSpec);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const response = await generatePortraitWithRetry(
        ai,
        parsedImage.mimeType,
        parsedImage.base64Data,
        prompt
      );

      const parts = response.candidates?.[0]?.content?.parts ?? [];
      const imagePart = parts.find(
        (part) =>
          typeof part.inlineData?.data === 'string' && part.inlineData.data.length > 0
      );

      if (!imagePart?.inlineData?.data) {
        res.status(502).json({
          ok: false,
          code: 'GENERATION_FAILED',
          message:
            'Não foi possível montar o retrato com esta foto. Tente outro enquadramento ou mantenha a foto original.',
        });
        return;
      }

      const rawOutMime = imagePart.inlineData.mimeType || 'image/png';
      const safeOutMime =
        rawOutMime === 'image/jpeg' ||
        rawOutMime === 'image/webp' ||
        rawOutMime === 'image/png'
          ? rawOutMime
          : 'image/png';

      res.status(200).json({
        ok: true,
        imageDataUrl: `data:${safeOutMime};base64,${imagePart.inlineData.data}`,
        uniformColorId: uniformSpec.id,
        sportId: sportKey,
      });
    } catch (err) {
      const status = extractStatusCode(err);
      const rawMsg =
        err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();

      if (
        status === 429 ||
        rawMsg.includes('resource_exhausted') ||
        rawMsg.includes('quota') ||
        rawMsg.includes('rate')
      ) {
        res.status(429).json({
          ok: false,
          code: 'QUOTA',
          message:
            'O estúdio de retratos atingiu o limite temporário de uso. Aguarde um pouco e tente novamente, ou mantenha a foto original.',
        });
        return;
      }

      if (
        status === 401 ||
        status === 403 ||
        rawMsg.includes('permission_denied') ||
        rawMsg.includes('api_key_invalid')
      ) {
        res.status(503).json({
          ok: false,
          code: 'UNAVAILABLE',
          message:
            'O estúdio de retratos não está ativo no momento. Você pode manter a foto original e concluir o cadastro.',
        });
        return;
      }

      console.error('[athlete-portrait] Portrait generation failed with status:', status || 'unknown');
      res.status(502).json({
        ok: false,
        code: 'GENERATION_FAILED',
        message:
          'Não conseguimos criar o retrato agora. Tente novamente em instantes ou mantenha a foto original.',
      });
    }
  });

  app.post('/api/ai/grand-final-intro', async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({ ok: false, fallback: true });
      return;
    }

    const apiKey = getConfiguredApiKey();
    if (!apiKey) {
      res.status(200).json({ ok: false, fallback: true });
      return;
    }

    const body = (req.body ?? {}) as {
      championshipName?: unknown;
      sportName?: unknown;
      playerA?: { name?: unknown; wins?: unknown; losses?: unknown; seed?: unknown; streak?: unknown };
      playerB?: { name?: unknown; wins?: unknown; losses?: unknown; seed?: unknown; streak?: unknown };
    };

    const sanitizeText = (v: unknown, maxLen: number, fallback: string) =>
      typeof v === 'string' && v.trim()
        ? v.trim().replace(/[\r\n\t]+/g, ' ').slice(0, maxLen)
        : fallback;

    const sanitizeInt = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) ? Math.max(0, Math.min(999, Math.round(n))) : 0;
    };

    const championshipName = sanitizeText(body.championshipName, 90, 'Campeonato da Arena');
    const sportName = sanitizeText(body.sportName, 40, 'Tênis de Mesa');
    const nameA = sanitizeText(body.playerA?.name, 60, 'Finalista A');
    const nameB = sanitizeText(body.playerB?.name, 60, 'Finalista B');
    const winsA = sanitizeInt(body.playerA?.wins);
    const lossesA = sanitizeInt(body.playerA?.losses);
    const seedA = Math.max(1, sanitizeInt(body.playerA?.seed) || 1);
    const streakA = sanitizeInt(body.playerA?.streak);
    const winsB = sanitizeInt(body.playerB?.wins);
    const lossesB = sanitizeInt(body.playerB?.losses);
    const seedB = Math.max(1, sanitizeInt(body.playerB?.seed) || 2);
    const streakB = sanitizeInt(body.playerB?.streak);

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: { 'User-Agent': 'aistudio-build' },
        },
      });

      const prompt = [
        `Crie textos curtos e empolgantes em português do Brasil para a vinheta de abertura da Grande Final do campeonato "${championshipName}" na modalidade "${sportName}".`,
        `Finalista A: ${nameA} (Cabeça #${seedA}, ${winsA}V-${lossesA}D, melhor sequência ${streakA}).`,
        `Finalista B: ${nameB} (Cabeça #${seedB}, ${winsB}V-${lossesB}D, melhor sequência ${streakB}).`,
        'Tom: locução esportiva editorial de alto impacto, frases curtas, diretas e empolgantes. Sem emojis e sem termos técnicos.',
      ].join('\n');

      const interactionPromise = ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'object',
          properties: {
            headline: {
              type: 'string',
              description: 'Título curto em caixa alta para a Grande Final (máximo 36 caracteres).',
            },
            subheadline: {
              type: 'string',
              description: 'Subtítulo épico curto resumindo o duelo (máximo 68 caracteres).',
            },
            introA: {
              type: 'string',
              description: 'Frase de impacto curta apresentando o Finalista A (máximo 56 caracteres).',
            },
            introB: {
              type: 'string',
              description: 'Frase de impacto curta apresentando o Finalista B (máximo 56 caracteres).',
            },
            climaxCallout: {
              type: 'string',
              description: 'Chamada curta em caixa alta após a contagem regressiva (máximo 26 caracteres).',
            },
          },
          required: ['headline', 'subheadline', 'introA', 'introB', 'climaxCallout'],
        },
      });

      const interaction = await Promise.race([
        interactionPromise,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 2200)),
      ]);

      let rawJson: string | undefined;
      if (interaction && typeof interaction === 'object') {
        const record = interaction as unknown as {
          output_text?: unknown;
          outputs?: Array<{ type?: string; text?: string }>;
        };
        if (typeof record.output_text === 'string' && record.output_text.trim()) {
          rawJson = record.output_text.trim();
        } else if (Array.isArray(record.outputs)) {
          const textOutput = record.outputs.find(
            (o) => o && o.type === 'text' && typeof o.text === 'string'
          );
          rawJson = textOutput?.text?.trim();
        }
      }

      if (!rawJson) {
        res.status(200).json({ ok: false, fallback: true });
        return;
      }

      const parsed = JSON.parse(rawJson) as Record<string, unknown>;
      res.status(200).json({
        ok: true,
        script: {
          headline: sanitizeText(parsed.headline, 44, 'A GRANDE FINAL DA ARENA'),
          subheadline: sanitizeText(
            parsed.subheadline,
            80,
            'Dois finalistas frente a frente pelo título máximo do torneio.'
          ),
          introA: sanitizeText(parsed.introA, 68, 'Campanha de destaque até a grande decisão.'),
          introB: sanitizeText(parsed.introB, 68, 'Chega embalado para disputar o troféu.'),
          climaxCallout: sanitizeText(parsed.climaxCallout, 32, 'VALE O TÍTULO!'),
        },
      });
    } catch {
      // Silent instant fallback signal so the Final match never gets delayed
      res.status(200).json({ ok: false, fallback: true });
    }
  });

  // Catch any unknown /api route with clean JSON 404
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      code: 'NOT_FOUND',
      message: 'Recurso não encontrado.',
    });
  });

  if (!IS_PRODUCTION) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARENA OS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ARENA OS server:', err);
  process.exit(1);
});
