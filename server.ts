import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel, Type } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

// Load Firebase projectId solely for ID token verification (requires no IAM).
let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    if (raw.projectId && raw.projectId !== 'remixed-project-id') {
      firebaseProjectId = raw.projectId;
    }
  }
} catch {
  // Ignore missing config at parse time
}

function getFirebaseAdminAuth() {
  if (!firebaseProjectId) {
    throw new Error('Firebase project configuration is missing.');
  }
  const app = getApps().length ? getApp() : initializeApp({ projectId: firebaseProjectId });
  return getAuth(app);
}

async function verifyTeacherBearerToken(token: string) {
  const auth = getFirebaseAdminAuth();
  const decoded = await auth.verifyIdToken(token);
  if (!decoded.email_verified) {
    throw new Error('Verified instructor email is required to broadcast.');
  }
  return decoded;
}

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY;
  if (!key || key === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
  }
  return key;
}

let sharedAi: GoogleGenAI | null = null;
let liveAiClient: GoogleGenAI | null = null;
let ttsAiClient: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  if (!sharedAi) {
    sharedAi = new GoogleGenAI({
      apiKey: getApiKey(),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedAi;
}

function getLiveAi(): GoogleGenAI {
  if (!liveAiClient) {
    liveAiClient = new GoogleGenAI({
      apiKey: getApiKey(),
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return liveAiClient;
}

function getTtsAi(): GoogleGenAI {
  if (!ttsAiClient) {
    ttsAiClient = new GoogleGenAI({
      apiKey: getApiKey(),
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return ttsAiClient;
}

const segmentAnalysisSchema = {
  type: Type.OBJECT,
  properties: {
    detectedLanguage: {
      type: Type.STRING,
      description: 'The primary language or mixed languages spoken in this segment.',
    },
    nativeTranslation: {
      type: Type.STRING,
      description: 'Accurate, natural translation into the student native language.',
    },
    simplifiedClassroomText: {
      type: Type.STRING,
      description:
        'A clear, plain-language restatement of the teacher utterance in the classroom instruction language, preserving academic rigor without confusing idioms.',
    },
    pragmaticIntent: {
      type: Type.STRING,
      description:
        'Short label for communicative intent (e.g., Direct Requirement, Polite Suggestion, Exam Hint, Rhetorical Question, Cultural Aside, Procedural Instruction).',
    },
    pragmaticExplanation: {
      type: Type.STRING,
      description:
        'Brief explanation of what the teacher actually expects the student to understand or do, decoding indirect politeness, tone, or urgency.',
    },
    vocabulary: {
      type: Type.ARRAY,
      description:
        'Up to 4 key academic, discipline-specific, idiomatic, or potentially unfamiliar words/phrases from the utterance.',
      items: {
        type: Type.OBJECT,
        properties: {
          term: { type: Type.STRING },
          phonetic: { type: Type.STRING, description: 'IPA or clear syllable pronunciation guide.' },
          partOfSpeech: { type: Type.STRING },
          contextualMeaning: {
            type: Type.STRING,
            description: 'Meaning specifically as used in this lecture context.',
          },
          nativeEquivalent: {
            type: Type.STRING,
            description: 'Concise equivalent in the student native language.',
          },
          exampleInClass: {
            type: Type.STRING,
            description: 'Short clear example sentence for reinforcement.',
          },
        },
        required: [
          'term',
          'phonetic',
          'partOfSpeech',
          'contextualMeaning',
          'nativeEquivalent',
          'exampleInClass',
        ],
      },
    },
    culturalNotes: {
      type: Type.ARRAY,
      description:
        'Up to 2 cultural, institutional, local academic, or sociolinguistic references needed for a foreign student to fully grasp the utterance.',
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          category: {
            type: Type.STRING,
            description:
              'Category such as Academic Norm, Local Idiom, Institutional Policy, or Cross-Cultural Pragmatics.',
          },
          explanation: { type: Type.STRING },
          classroomTip: {
            type: Type.STRING,
            description: 'Actionable advice on how a student should respond or act in this country/classroom.',
          },
        },
        required: ['title', 'category', 'explanation', 'classroomTip'],
      },
    },
  },
  required: [
    'detectedLanguage',
    'nativeTranslation',
    'simplifiedClassroomText',
    'pragmaticIntent',
    'pragmaticExplanation',
    'vocabulary',
    'culturalNotes',
  ],
};

function formatApiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  if (message.includes('GEMINI_API_KEY')) {
    return { status: 500, message };
  }
  if (message.includes('403') || message.includes('PERMISSION_DENIED')) {
    return { status: 403, message: 'API permission denied. Please verify your Gemini API key in Settings > Secrets.' };
  }
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
    return { status: 429, message: 'Rate limit reached. Please wait a moment before sending another segment.' };
  }
  return { status: 500, message };
}

interface SegmentAnalysisPayload {
  detectedLanguage: string;
  nativeTranslation: string;
  simplifiedClassroomText: string;
  pragmaticIntent: string;
  pragmaticExplanation: string;
  vocabulary: Array<{
    term: string;
    phonetic: string;
    partOfSpeech: string;
    contextualMeaning: string;
    nativeEquivalent: string;
    exampleInClass: string;
  }>;
  culturalNotes: Array<{
    title: string;
    category: string;
    explanation: string;
    classroomTip: string;
  }>;
}

async function analyzeSegmentWithGemini(params: {
  text: string;
  teacherLanguage: string;
  teacherBackground: string;
  studentLanguage: string;
  hostCountry: string;
  courseDomain: string;
}): Promise<SegmentAnalysisPayload> {
  const ai = getAi();
  const prompt = [
    `Analyze the following live classroom utterance for an international student studying abroad.`,
    `Host Country / Academic Culture: ${params.hostCountry}`,
    `Course Subject: ${params.courseDomain}`,
    `Teacher Speech Language / Expected Accent Context: ${params.teacherLanguage} (${params.teacherBackground})`,
    `Student Native Language: ${params.studentLanguage}`,
    ``,
    `Teacher Utterance: "${params.text.trim()}"`,
    ``,
    `Provide: (1) accurate translation into ${params.studentLanguage}, (2) simplified plain-language version in the classroom language, (3) pragmatic intent and hidden expectations (e.g., indirect requests, grading cues, idioms), (4) up to 4 high-value vocabulary items with phonetic guides, and (5) up to 2 cultural/academic context notes relevant to ${params.hostCountry} classrooms.`,
  ].join('\n');

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are LinguaBridge, helping foreign students understand teachers from any linguistic or cultural background. Always write nativeTranslation and nativeEquivalent in the requested studentLanguage, while keeping vocabulary terms anchored to the teacher utterance. Be concise, accurate, empathetic, and culturally perceptive.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: segmentAnalysisSchema,
    },
  });

  const raw = (response.text ?? '{}').trim();
  return JSON.parse(raw) as SegmentAnalysisPayload;
}

async function synthesizeSpeechWav(text: string): Promise<string | null> {
  const ttsAi = getTtsAi();
  const response = await ttsAi.models.generateContent({
    model: 'gemini-3.8-flash-lite-tts',
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: text.trim(),
            speechMetadata: {
              style: 'Clear, warm, articulate academic tutor speaking at a steady pace',
            },
          },
        ],
      },
    ],
    config: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: 'Kore' },
        },
      },
    },
  });

  return response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data ?? null;
}

interface RoomSegment {
  id: string;
  timestamp: string;
  speakerText: string;
  analysesByLang: Record<string, SegmentAnalysisPayload>;
  audioByLang: Record<string, string>;
}

interface StudentListener {
  ws: WebSocket;
  studentLanguage: string;
  audioEnabled: boolean;
}

interface ClassroomRoom {
  classCode: string;
  teacherUid: string | null;
  teacherName: string;
  teacherLanguage: string;
  teacherLanguageCode: string;
  teacherBackground: string;
  hostCountry: string;
  courseDomain: string;
  isLive: boolean;
  teacherWs: WebSocket | null;
  teacherPreviewLang: string;
  liveSession: Awaited<ReturnType<ReturnType<typeof getLiveAi>['live']['connect']>> | null;
  students: Set<StudentListener>;
  segments: RoomSegment[];
  sentenceBuffer: string;
  flushTimer: ReturnType<typeof setTimeout> | null;
}

const rooms = new Map<string, ClassroomRoom>();

function isValidClassCode(code: string): boolean {
  return /^[A-Z0-9]{6}$/.test(code);
}

function getOrCreateRoom(classCode: string): ClassroomRoom {
  let room = rooms.get(classCode);
  if (!room) {
    room = {
      classCode,
      teacherUid: null,
      teacherName: 'Instructor',
      teacherLanguage: 'Auto-detect',
      teacherLanguageCode: '',
      teacherBackground: 'International or host-country instructor',
      hostCountry: 'United States',
      courseDomain: 'General Lecture',
      isLive: false,
      teacherWs: null,
      teacherPreviewLang: 'Spanish',
      liveSession: null,
      students: new Set(),
      segments: [],
      sentenceBuffer: '',
      flushTimer: null,
    };
    rooms.set(classCode, room);
  }
  return room;
}

function broadcastPresence(room: ClassroomRoom) {
  const payload = JSON.stringify({
    type: 'presence',
    listenerCount: room.students.size,
    isLive: room.isLive,
    teacherName: room.teacherName,
    courseDomain: room.courseDomain,
    hostCountry: room.hostCountry,
    teacherLanguage: room.teacherLanguage,
  });

  if (room.teacherWs && room.teacherWs.readyState === WebSocket.OPEN) {
    room.teacherWs.send(payload);
  }
  for (const student of room.students) {
    if (student.ws.readyState === WebSocket.OPEN) {
      student.ws.send(payload);
    }
  }
}

async function processAndBroadcastUtterance(room: ClassroomRoom, rawText: string) {
  const speakerText = rawText.trim();
  if (speakerText.length < 4) return;

  const segment: RoomSegment = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }),
    speakerText,
    analysesByLang: {},
    audioByLang: {},
  };

  room.segments = [segment, ...room.segments].slice(0, 60);

  const segmentNotice = JSON.stringify({
    type: 'finalSegment',
    segment: {
      id: segment.id,
      timestamp: segment.timestamp,
      speakerText: segment.speakerText,
    },
  });

  if (room.teacherWs && room.teacherWs.readyState === WebSocket.OPEN) {
    room.teacherWs.send(segmentNotice);
  }
  for (const student of room.students) {
    if (student.ws.readyState === WebSocket.OPEN) {
      student.ws.send(segmentNotice);
    }
  }

  // Collect distinct target languages needed in the room
  const languagesNeeded = new Set<string>();
  if (room.teacherWs && room.teacherPreviewLang) {
    languagesNeeded.add(room.teacherPreviewLang);
  }
  for (const student of room.students) {
    if (student.studentLanguage) {
      languagesNeeded.add(student.studentLanguage);
    }
  }

  await Promise.all(
    Array.from(languagesNeeded).map(async (lang) => {
      try {
        const analysis = await analyzeSegmentWithGemini({
          text: speakerText,
          teacherLanguage: room.teacherLanguage,
          teacherBackground: room.teacherBackground,
          studentLanguage: lang,
          hostCountry: room.hostCountry,
          courseDomain: room.courseDomain,
        });

        segment.analysesByLang[lang] = analysis;

        const analysisMsg = JSON.stringify({
          type: 'segmentAnalysis',
          segmentId: segment.id,
          studentLanguage: lang,
          analysis,
        });

        if (
          room.teacherWs &&
          room.teacherWs.readyState === WebSocket.OPEN &&
          room.teacherPreviewLang === lang
        ) {
          room.teacherWs.send(analysisMsg);
        }

        const audioSubscribers: StudentListener[] = [];
        for (const student of room.students) {
          if (student.studentLanguage === lang && student.ws.readyState === WebSocket.OPEN) {
            student.ws.send(analysisMsg);
            if (student.audioEnabled) {
              audioSubscribers.push(student);
            }
          }
        }

        if (audioSubscribers.length > 0 && analysis.nativeTranslation) {
          const audioBase64 = await synthesizeSpeechWav(analysis.nativeTranslation);
          if (audioBase64) {
            segment.audioByLang[lang] = audioBase64;
            const audioMsg = JSON.stringify({
              type: 'translatedAudio',
              segmentId: segment.id,
              studentLanguage: lang,
              audioBase64,
              mimeType: 'audio/wav',
            });
            for (const sub of audioSubscribers) {
              if (sub.ws.readyState === WebSocket.OPEN) {
                sub.ws.send(audioMsg);
              }
            }
          }
        }
      } catch (err) {
        const { message } = formatApiError(err);
        const errMsg = JSON.stringify({
          type: 'segmentError',
          segmentId: segment.id,
          studentLanguage: lang,
          message,
        });
        if (
          room.teacherWs &&
          room.teacherWs.readyState === WebSocket.OPEN &&
          room.teacherPreviewLang === lang
        ) {
          room.teacherWs.send(errMsg);
        }
        for (const student of room.students) {
          if (student.studentLanguage === lang && student.ws.readyState === WebSocket.OPEN) {
            student.ws.send(errMsg);
          }
        }
      }
    })
  );
}

function flushRoomBuffer(room: ClassroomRoom) {
  if (room.flushTimer) {
    clearTimeout(room.flushTimer);
    room.flushTimer = null;
  }
  const text = room.sentenceBuffer.trim();
  room.sentenceBuffer = '';
  if (text.length >= 6) {
    void processAndBroadcastUtterance(room, text);
  }
}

function scheduleRoomFlush(room: ClassroomRoom) {
  if (room.flushTimer) {
    clearTimeout(room.flushTimer);
  }
  const buffered = room.sentenceBuffer.trim();
  if (/[.!?。！？]\s*$/.test(buffered) || buffered.split(/\s+/).length >= 22) {
    flushRoomBuffer(room);
    return;
  }
  room.flushTimer = setTimeout(() => {
    flushRoomBuffer(room);
  }, 2200);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Teacher-only authenticated endpoint to broadcast an audio clip or text utterance to all students in their Class Code room
  app.post('/api/classroom/:code/broadcast', async (req, res) => {
    try {
      const code = String(req.params.code || '').trim().toUpperCase();
      if (!isValidClassCode(code)) {
        return res.status(400).json({ error: 'Invalid 6-character class code.' });
      }

      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Teacher authentication token is required.' });
      }

      const decoded = await verifyTeacherBearerToken(token);
      const room = getOrCreateRoom(code);

      if (room.teacherUid && room.teacherUid !== decoded.uid) {
        return res.status(403).json({
          error: 'Only the authenticated teacher who created this class code can broadcast.',
        });
      }

      room.teacherUid = decoded.uid;
      if (typeof req.body?.teacherName === 'string' && req.body.teacherName.trim()) {
        room.teacherName = req.body.teacherName.trim().slice(0, 100);
      }
      if (typeof req.body?.teacherLanguage === 'string') {
        room.teacherLanguage = req.body.teacherLanguage.trim().slice(0, 60);
      }
      if (typeof req.body?.teacherBackground === 'string') {
        room.teacherBackground = req.body.teacherBackground.trim().slice(0, 160);
      }
      if (typeof req.body?.hostCountry === 'string') {
        room.hostCountry = req.body.hostCountry.trim().slice(0, 80);
      }
      if (typeof req.body?.courseDomain === 'string') {
        room.courseDomain = req.body.courseDomain.trim().slice(0, 120);
      }
      if (typeof req.body?.teacherPreviewLang === 'string') {
        room.teacherPreviewLang = req.body.teacherPreviewLang.trim().slice(0, 60);
      }

      const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
      if (!text) {
        return res.status(400).json({ error: 'Utterance text is required.' });
      }

      void processAndBroadcastUtterance(room, text);
      return res.json({ ok: true });
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  // Teacher-only authenticated audio clip transcription + broadcast
  app.post('/api/transcribe-audio', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        return res.status(401).json({ error: 'Teacher authentication is required to upload classroom audio.' });
      }
      await verifyTeacherBearerToken(token);

      const { audioBase64, mimeType = 'audio/webm', teacherLanguage = 'Auto-detect' } = req.body ?? {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ error: 'Audio payload is required.' });
      }

      const ai = getAi();
      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            { inlineData: { mimeType, data: audioBase64 } },
            {
              text:
                teacherLanguage && teacherLanguage !== 'Auto-detect'
                  ? `Transcribe this classroom speech accurately. The speaker may have a regional or non-native accent and speak ${teacherLanguage} or mix languages.`
                  : 'Transcribe this classroom speech accurately, preserving exact words even if the speaker has a non-native accent or switches languages.',
            },
          ],
        },
      });

      return res.json({ transcript: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/analyze-segment', async (req, res) => {
    try {
      const {
        text,
        teacherLanguage = 'Auto-detect',
        teacherBackground = 'International or local university instructor',
        studentLanguage = 'Spanish',
        hostCountry = 'United States',
        courseDomain = 'Human-Computer Interaction',
      } = req.body ?? {};

      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Transcript text is required.' });
      }

      const parsed = await analyzeSegmentWithGemini({
        text,
        teacherLanguage,
        teacherBackground,
        studentLanguage,
        hostCountry,
        courseDomain,
      });
      return res.json(parsed);
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/tts', async (req, res) => {
    try {
      const { text } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Text for speech synthesis is required.' });
      }

      const base64Audio = await synthesizeSpeechWav(text);
      if (!base64Audio) {
        return res.status(502).json({ error: 'No audio data returned by speech synthesis.' });
      }

      return res.json({ audioBase64: base64Audio, mimeType: 'audio/wav' });
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/ask-context', async (req, res) => {
    try {
      const {
        question,
        recentTranscript = '',
        studentLanguage = 'Spanish',
        hostCountry = 'United States',
        courseDomain = 'Human-Computer Interaction',
      } = req.body ?? {};

      if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'Question is required.' });
      }

      const ai = getAi();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [
          `Student Native Language: ${studentLanguage}`,
          `Host Country: ${hostCountry}`,
          `Course: ${courseDomain}`,
          recentTranscript ? `Recent Lecture Context:\n${recentTranscript}` : '',
          `Student's Silent Question: ${question.trim()}`,
          `Give a concise, reassuring answer in ${studentLanguage} (with key classroom terms in parentheses in the lecture language) plus one practical cultural or academic tip.`,
        ]
          .filter(Boolean)
          .join('\n\n'),
        config: {
          systemInstruction:
            'You are a silent classroom comprehension companion for international students. Keep answers brief enough to read between lecture slides (under 110 words).',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      return res.json({ answer: (response.text ?? '').trim() });
    } catch (err) {
      const { status, message } = formatApiError(err);
      return res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  wss.on('connection', async (clientWs: WebSocket, req) => {
    try {
      const url = new URL(req.url || '/ws/live', `http://${req.headers.host || 'localhost'}`);
      const role = url.searchParams.get('role') === 'teacher' ? 'teacher' : 'student';
      const code = (url.searchParams.get('code') || '').trim().toUpperCase();

      if (!isValidClassCode(code)) {
        clientWs.send(JSON.stringify({ type: 'error', message: 'Valid 6-character class code is required.' }));
        clientWs.close();
        return;
      }

      const room = getOrCreateRoom(code);

      if (role === 'teacher') {
        const token = url.searchParams.get('token') || '';
        if (!token) {
          clientWs.send(
            JSON.stringify({ type: 'error', message: 'Teacher authentication token is required to speak.' })
          );
          clientWs.close();
          return;
        }

        const decoded = await verifyTeacherBearerToken(token);
        if (room.teacherUid && room.teacherUid !== decoded.uid) {
          clientWs.send(
            JSON.stringify({
              type: 'error',
              message: 'Only the authenticated instructor of this class code may broadcast audio.',
            })
          );
          clientWs.close();
          return;
        }

        room.teacherUid = decoded.uid;
        room.teacherName = url.searchParams.get('teacherName') || decoded.name || 'Instructor';
        room.teacherLanguage = url.searchParams.get('teacherLanguage') || 'Auto-detect';
        room.teacherLanguageCode = url.searchParams.get('sourceLang') || '';
        room.teacherBackground =
          url.searchParams.get('teacherBackground') || 'International or host-country instructor';
        room.hostCountry = url.searchParams.get('hostCountry') || 'United States';
        room.courseDomain = url.searchParams.get('courseDomain') || 'General Lecture';
        room.teacherPreviewLang = url.searchParams.get('previewLang') || 'Spanish';

        // Close any previous teacher socket for this room cleanly
        if (room.teacherWs && room.teacherWs !== clientWs && room.teacherWs.readyState === WebSocket.OPEN) {
          room.teacherWs.close();
        }
        if (room.liveSession) {
          try {
            room.liveSession.close();
          } catch {
            // Ignore
          }
          room.liveSession = null;
        }

        room.teacherWs = clientWs;
        const liveAi = getLiveAi();
        const session = await liveAi.live.connect({
          model: 'gemini-3.5-transcribe-live',
          config: {
            responseModalities: [Modality.TEXT],
            inputAudioTranscription: {
              languageCodes: room.teacherLanguageCode ? [room.teacherLanguageCode] : [],
            },
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              const content = message.serverContent;
              if (content?.interimInputTranscription?.text) {
                const interim = `${room.sentenceBuffer} ${content.interimInputTranscription.text}`.trim();
                const interimMsg = JSON.stringify({ type: 'interimTranscript', text: interim });
                if (room.teacherWs?.readyState === WebSocket.OPEN) {
                  room.teacherWs.send(interimMsg);
                }
                for (const student of room.students) {
                  if (student.ws.readyState === WebSocket.OPEN) {
                    student.ws.send(interimMsg);
                  }
                }
              }

              if (content?.inputTranscription?.text) {
                room.sentenceBuffer = `${room.sentenceBuffer} ${content.inputTranscription.text}`.trim();
                const interimMsg = JSON.stringify({
                  type: 'interimTranscript',
                  text: room.sentenceBuffer,
                });
                if (room.teacherWs?.readyState === WebSocket.OPEN) {
                  room.teacherWs.send(interimMsg);
                }
                for (const student of room.students) {
                  if (student.ws.readyState === WebSocket.OPEN) {
                    student.ws.send(interimMsg);
                  }
                }
                scheduleRoomFlush(room);
              }

              if (content?.turnComplete) {
                flushRoomBuffer(room);
              }
            },
            onerror: (err: unknown) => {
              const errMsg = JSON.stringify({
                type: 'error',
                message: err instanceof Error ? err.message : 'Live teacher transcription error.',
              });
              if (room.teacherWs?.readyState === WebSocket.OPEN) {
                room.teacherWs.send(errMsg);
              }
            },
            onclose: () => {
              room.isLive = false;
              broadcastPresence(room);
            },
          },
        });

        room.liveSession = session;
        room.isLive = true;

        clientWs.send(
          JSON.stringify({
            type: 'ready',
            role: 'teacher',
            classCode: room.classCode,
            listenerCount: room.students.size,
            segments: room.segments.map((s) => ({
              id: s.id,
              timestamp: s.timestamp,
              speakerText: s.speakerText,
              analysis: s.analysesByLang[room.teacherPreviewLang],
            })),
          })
        );
        broadcastPresence(room);

        clientWs.on('message', (rawData) => {
          try {
            const payload = JSON.parse(rawData.toString());
            if (payload.audio && room.liveSession) {
              room.liveSession.sendRealtimeInput({
                audio: { data: payload.audio, mimeType: 'audio/pcm;rate=16000' },
              });
            }
          } catch {
            // Ignore malformed frame
          }
        });

        clientWs.on('close', () => {
          if (room.teacherWs === clientWs) {
            flushRoomBuffer(room);
            room.teacherWs = null;
            room.isLive = false;
            try {
              room.liveSession?.close();
            } catch {
              // Ignore
            }
            room.liveSession = null;
            broadcastPresence(room);
          }
        });
      } else {
        // Student listener joining via Class Code (no mic input allowed)
        const studentLanguage = url.searchParams.get('studentLanguage') || 'Spanish';
        const audioEnabled = url.searchParams.get('audioEnabled') === 'true';

        // Sync initial classroom metadata if provided from Firestore lookup on an uninitialized room
        if (!room.teacherUid) {
          const hintTeacher = url.searchParams.get('teacherName');
          const hintCourse = url.searchParams.get('courseDomain');
          const hintCountry = url.searchParams.get('hostCountry');
          const hintLang = url.searchParams.get('teacherLanguage');
          if (hintTeacher) room.teacherName = hintTeacher;
          if (hintCourse) room.courseDomain = hintCourse;
          if (hintCountry) room.hostCountry = hintCountry;
          if (hintLang) room.teacherLanguage = hintLang;
        }

        const listener: StudentListener = {
          ws: clientWs,
          studentLanguage,
          audioEnabled,
        };
        room.students.add(listener);

        clientWs.send(
          JSON.stringify({
            type: 'ready',
            role: 'student',
            classCode: room.classCode,
            isLive: room.isLive,
            listenerCount: room.students.size,
            teacherName: room.teacherName,
            courseDomain: room.courseDomain,
            hostCountry: room.hostCountry,
            teacherLanguage: room.teacherLanguage,
            segments: room.segments.map((s) => ({
              id: s.id,
              timestamp: s.timestamp,
              speakerText: s.speakerText,
              analysis: s.analysesByLang[listener.studentLanguage],
            })),
          })
        );
        broadcastPresence(room);

        // If student joined with history needing analysis in their language, analyze latest segment seamlessly
        const latest = room.segments[0];
        if (latest && !latest.analysesByLang[listener.studentLanguage]) {
          void (async () => {
            try {
              const analysis = await analyzeSegmentWithGemini({
                text: latest.speakerText,
                teacherLanguage: room.teacherLanguage,
                teacherBackground: room.teacherBackground,
                studentLanguage: listener.studentLanguage,
                hostCountry: room.hostCountry,
                courseDomain: room.courseDomain,
              });
              latest.analysesByLang[listener.studentLanguage] = analysis;
              if (clientWs.readyState === WebSocket.OPEN) {
                clientWs.send(
                  JSON.stringify({
                    type: 'segmentAnalysis',
                    segmentId: latest.id,
                    studentLanguage: listener.studentLanguage,
                    analysis,
                  })
                );
              }
            } catch {
              // Ignore background catch-up failure
            }
          })();
        }

        clientWs.on('message', (rawData) => {
          try {
            const payload = JSON.parse(rawData.toString());
            if (payload.type === 'updatePreferences') {
              if (typeof payload.studentLanguage === 'string' && payload.studentLanguage.trim()) {
                listener.studentLanguage = payload.studentLanguage.trim();
              }
              if (typeof payload.audioEnabled === 'boolean') {
                listener.audioEnabled = payload.audioEnabled;
              }
            }
            // Any audio frames sent by a student socket are strictly ignored.
          } catch {
            // Ignore malformed client message
          }
        });

        clientWs.on('close', () => {
          room.students.delete(listener);
          broadcastPresence(room);
        });
      }
    } catch (err) {
      const { message } = formatApiError(err);
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify({ type: 'error', message }));
        clientWs.close();
      }
    }
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LinguaBridge server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LinguaBridge server:', err);
  process.exit(1);
});
