# AGENTS.md — LinguaBridge Engineering & Architectural Conventions

This document defines the strict engineering contracts, security rules, AI model routing, and UI conventions for engineers and AI coding agents working on **LinguaBridge**.

---

## 1. Scope & Product Separation

- **Classroom-Only UI**: Keep the web application focused exclusively on live classroom workflows (**Live Class**, **Study Deck**, **Cultural Atlas**). Do **not** add HCI research study dashboards, telemetry export UI, or methodology viewers into the React frontend—keep research goals and experimental protocols in [`README.md`](README.md) and [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).
- **Asymmetric Classroom Roles (Auth-Driven, No Guest Role Switcher)**:
  - **Student Default (Unauthenticated / Guest)**: Guests see *only* the streamlined 6-character **Class Code** join flow (`^[A-Z0-9]{6}$`), language selector, listen-only classroom workspace, **Ask AI Quietly** (student-to-AI private clarifier), **Study Deck**, and **Cultural Atlas**—never show instructor controls or a manual role-switcher toggle to students.
  - **Instructor (`teacherUser !== null`)**: Only after signing in via Firebase Google Authentication (`email_verified === true`) does the UI render the **Broadcast Studio** (`Broadcast Studio` and `Cultural Atlas` tabs—omitting student-only `Study Deck`, bookmark buttons, and `Ask AI Quietly`). Student WebSockets must never be allowed to send audio frames into a room's Gemini Live session.

---

## 2. Authentication, Firestore & Security Contracts

### Firebase Setup (`src/firebase.ts`, `firebase-blueprint.json`, `firestore.rules`)
- **Database Initialization**: Always initialize Firestore with `getFirestore(app, firebaseConfig.firestoreDatabaseId)`.
- **Error Handling**: Every Firestore read/write/listener must wrap errors with `handleFirestoreError(error, OperationType.*, path)` producing structured `FirestoreErrorInfo` JSON, and the app root (`src/main.tsx`) must remain wrapped in `ErrorBoundary`.
- **PII Isolation**: Never store teacher `email` or other PII inside `/classrooms/{classCode}` (which supports single-document `get` by `classCode`). Store PII strictly in `/teachers/{teacherId}` (`allow get: if isSignedIn() && request.auth.uid == teacherId`).
- **Rule Validation**: Any edit to `firebase-blueprint.json` or `firestore.rules` must be checked with `npx eslint firestore.rules` (using `@firebase/eslint-plugin-security-rules`) and redeployed.
- **Server-Side Token Verification (`server.ts`)**:
  - Initialize `firebase-admin/app` using **only** `{ projectId: firebaseProjectId }` and verify teacher tokens with `getAuth(app).verifyIdToken(token)` (does not require IAM).
  - Never add IAM-dependent `firebase-admin` Firestore/Auth management calls on Starter Tier projects.

---

## 3. Server-Side Gemini & Audio Pipelines (`server.ts`)

- **Key Isolation**: All `@google/genai` SDK calls live exclusively in `server.ts`. Never import `@google/genai` in `src/` or expose `GEMINI_API_KEY` to browser code.
- **Three Module-Scope Clients**:
  - `ai`: Standard client for `gemini-4-hydrogen` (`POST /api/analyze-segment`, `POST /api/ask-context`, and room fan-out analysis) and `gemini-3.5-transcribe` (`POST /api/transcribe-audio`).
  - `liveAi`: Dedicated `apiVersion: "v1beta"` client for `gemini-3.5-transcribe-live` over `/ws/live`.
  - `ttsAi`: Dedicated `apiVersion: "v1beta"` client for `gemini-3.8-flash-lite-tts` (`POST /api/tts` and per-language student translated audio broadcast).
- **Audio Formats**:
  - Teacher microphone capture (`src/hooks/useClassroomSession.ts`): 16-bit signed little-endian PCM at **16,000 Hz** (`audio/pcm;rate=16000`).
  - TTS output (`gemini-3.8-flash-lite-tts` unary): Complete `audio/wav` RIFF file in base64; play sequentially via `HTMLAudioElement` queue (`audioQueueRef`) without overlapping clips.

---

## 4. PWA & Offline Persistence Rules

- **Plugin**: Configured in `vite.config.ts` via `vite-plugin-pwa` (`registerType: 'autoUpdate'`, `devOptions: { enabled: true, type: 'module' }`).
- **Registration**: Registered in `src/main.tsx` via `registerSW({ immediate: true })` (`"vite-plugin-pwa/client"` declared in `tsconfig.json`).
- **Manifest & Assets**: Keep `short_name` $\le 12$ chars (`LinguaBridge`), separate `purpose: "any"` and padded `purpose: "maskable"` icons, and `180x180` PNG `apple-touch-icon.png` in `public/`.
- **Offline Study Deck**: Saved vocabulary, cultural notes, and the live-lecture auto-save preference persist in `localStorage` (`linguabridge_saved_vocab_v1`, `linguabridge_saved_cultural_v1`, `linguabridge_autosave_deck_v1`). Incoming student segments automatically populate the **Study Deck** while auto-save is active (respecting manual deletions), and students can also save cards from the **Cultural Atlas**, add custom notes, load the Starter Academic Pack, use Practice Recall, and export Markdown offline.

---

## 5. UI & Accessibility Standards

- **Typography**: `Bricolage Grotesque` (display), `Plus Jakarta Sans` (body), `IBM Plex Mono` (Class Codes, timestamps, phonetics, tabular counts).
- **Top Bar Contract**: Strictly single-row, 3 zones (`LinguaBridge` wordmark, 3 single-line nav buttons `Live Class` / `Study Deck` / `Cultural Atlas`, 1 auth action button `Teacher Sign In` / `Sign Out`).
- **Zero-Pill Metadata**: Render static metadata as unboxed inline text separated by `·`.
- **Dual Theme**: Keep Tailwind v4 `@custom-variant dark (&:where(.dark, .dark *));` in `src/index.css` and pair all light/dark surface, border, and text utilities.

---

## 6. Verification Commands

Run all three checks before completing changes:
```bash
npm run lint                  # TypeScript check (tsc --noEmit)
npx eslint firestore.rules    # Firestore security rules audit
npm run build                 # Vite + VitePWA production bundle build
```
