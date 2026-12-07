# LinguaBridge — Real-Time Classroom Vocabulary, Transcript & Cultural Context PWA

**LinguaBridge** is an installable Progressive Web App (PWA) developed as part of a Human-Computer Interaction (HCI) research initiative to help international students learning in a foreign language in a host country—taught by instructors who may be native speakers, international scholars, or multilingual code-switchers.

> **Classroom-First UI**: The application interface itself stays focused purely on live classroom comprehension (**Live Class**, **Study Deck**, and **Cultural Atlas**). All HCI research goals, study protocols, and evaluation methodologies are documented here in `README.md` and [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).

---

## 1. Research Goal & Problem Statement

### The Classroom Challenge
Students studying abroad face a **triple comprehension barrier** during live lectures, seminars, and studio critiques:

1. **Linguistic & Accent Variability**: Instructors may speak rapidly, use regional or non-native accents, or switch between technical loanwords and conversational idioms.
2. **Domain Vocabulary Overload**: Discipline-specific terminology introduced verbally in real time is hard to look up manually without losing track of the lecture.
3. **Pragmatic & Cultural Opacity**: Crucial expectations are often embedded in indirect phrasing or host-country academic norms (e.g., *"you might want to run this by office hours"*, *"we don't mark on a curve"*, *"let's table that"*, or seminar *zemi* etiquette).

### Core Project Goal
LinguaBridge investigates a **teacher-broadcast, student-listen** classroom model:
- Only the **authenticated instructor** speaks into their own device (preventing background classroom noise and multi-mic echo while ensuring pedagogical authority).
- Students join frictionlessly on their own devices using a **6-character Class Code** (or direct join link), select their native language, and receive real-time transcripts, optional translated audio, instant vocabulary phonetics, and host-country cultural/pragmatic context aids.

---

## 2. HCI Theoretical Foundations

| Framework | Application in LinguaBridge |
| :--- | :--- |
| **Cognitive Load Theory (Sweller)** | Separates raw verbatim captions from concise native-language translations and structured vocabulary cards, minimizing split-attention and dictionary-switching overhead. |
| **Dual-Channel Processing (Paivio / Mayer)** | Pairs visual transcript & context cards with optional translated audio playback and on-demand word pronunciation TTS so students can choose visual, auditory, or hybrid support. |
| **Cross-Cultural Pragmatics (Thomas / Spencer-Oatey)** | Explicitly surfaces *pragmatic intent* (e.g., Direct Requirement vs. Polite Suggestion vs. Exam Hint) to prevent pragmatic misunderstandings across differing academic cultures. |
| **Teacher-Anchored Classroom Ergonomics** | Isolates microphone capture to the verified instructor's device while giving students silent, glanceable mobile/desktop controls (`44px+` thumb targets) and offline PWA study-deck persistence. |

---

## 3. Detailed Research Methodology

For full experimental instruments, participant sampling, and ethical safeguards, see [`docs/METHODOLOGY.md`](docs/METHODOLOGY.md).

### Research Questions
- **RQ1 (Cognitive Load & Comprehension)**: How does real-time vocabulary and cultural context scaffolding affect extraneous cognitive load (NASA-TLX) and lecture comprehension compared to verbatim captions alone?
- **RQ2 (Multilingual & Accented Speech Resilience)**: How effectively does a single-speaker teacher-broadcast live speech pipeline handle non-native accents, rapid speaking rates, and code-switching across diverse host countries?
- **RQ3 (Pragmatic Confidence & Participation)**: Does decoding indirect cultural cues in real time increase students' confidence to follow instructions, attend office hours, and participate in seminars?

### Three-Phase Mixed-Methods Study Design

#### Phase A — Formative Contextual Inquiry & Co-Design ($N = 16\text{–}24$)
- **Participants**: International undergraduate and graduate students studying across diverse host countries (e.g., US, UK, Japan, Germany) paired with instructors of varied linguistic backgrounds.
- **Methods**: Semi-structured critical-incident interviews and classroom observation logs cataloging moments of linguistic, idiomatic, or cultural breakdown.
- **Outcome**: Four-layer comprehension schema (`nativeTranslation`, `simplifiedClassroomText`, `pragmaticIntent`, `vocabulary`, `culturalNotes`) and the host-country **Cultural Atlas**.

#### Phase B — Counterbalanced Within-Subjects Lab Evaluation ($N = 24\text{–}32$)
- **Conditions**:
  - **Baseline (Condition A)**: Standard live verbatim classroom captions only.
  - **Experimental (Condition B)**: LinguaBridge teacher-broadcast transcript + real-time vocabulary & cultural context cards + optional translated audio & pronunciation TTS.
- **Protocol**: Participants listen as students via Class Code to counterbalanced 8–10 minute multilingual/cross-cultural lecture segments (matching the scenario profiles in `src/data/classroomScenarios.ts`), complete literal + pragmatic comprehension quizzes, and rate workload (**NASA-TLX**) and usability (**SUS**).

#### Phase C — Two-Week Longitudinal Classroom Deployment (PWA Field Trial)
- **Deployment**: Instructors authenticate and broadcast live lectures using Class Codes; enrolled international students install LinguaBridge as a standalone PWA on phones or laptops to follow along silently and review saved vocabulary/cultural cards offline in their **Study Deck**.
- **Measures**: Comprehension quizzes, **Study Deck** recall logs, and weekly semi-structured reflection diaries.

---

## 4. System Architecture & Role Model

### Authentication & Classroom Access Control
- **Automatic Auth-Driven Role Separation (Low Cognitive Load)**:
  - **Guest / Student Default**: Opening the app shows *only* a focused **Class Code** join card (`AB3K9M`), native language picker, and translated audio toggle—never exposing instructor controls or role-switcher clutter to students.
  - **Authenticated Instructor (`src/firebase.ts`)**: Teachers sign in via Firebase Google Authentication (`Teacher Sign In` in the header), which switches the workspace to their **Instructor Studio** to create/manage Class Codes and broadcast speech from their own device.
- **Firestore Data Model (`firebase-blueprint.json`, `firestore.rules`)**:
  - `/teachers/{teacherId}`: Private instructor profile (`uid`, `displayName`, `email`, `updatedAt`), strictly accessible only to the owning authenticated user.
  - `/classrooms/{classCode}`: Classroom session metadata indexed by a 6-character uppercase code (`^[A-Z0-9]{6}$`), storing non-PII room attributes (`title`, `teacherUid`, `teacherName`, `teacherLanguage`, `hostCountry`, `courseDomain`, `isActive`). Readable by exact `classCode` lookup; writable/listable only by the owning verified teacher.
- **Server-Side Token Verification (`server.ts`)**: Both WebSocket (`/ws/live?role=teacher`) and HTTP broadcast endpoints (`/api/classroom/:code/broadcast`, `/api/transcribe-audio`) verify the Firebase ID token using `firebase-admin/auth` (`verifyIdToken`) and enforce `room.teacherUid === decoded.uid`.

### Real-Time Teacher Broadcast & Student Listener Pipeline (`server.ts`)
- **Teacher Device -> Server**: Authenticated teacher streams 16 kHz raw 16-bit PCM microphone audio (or uploads an audio clip / types a lecture line) to `/ws/live?role=teacher&code=XXXXXX&token=...`.
- **Live Speech Recognition (`gemini-3.5-transcribe-live`)**: Converts the teacher's speech into interim and sentence-buffered finalized transcripts across accents and code-switching.
- **Per-Language Fan-Out (`gemini-4-hydrogen`)**: Deduplicates the distinct `studentLanguage` preferences connected in that `classCode` room, generates structured vocabulary phonetics, pragmatic intent, and host-country cultural notes once per language, and broadcasts tailored updates to matching students.
- **Optional Translated Audio (`gemini-3.8-flash-lite-tts`)**: When a student enables **Translated Audio**, the server synthesizes 24 kHz WAV speech of `nativeTranslation` and queues it cleanly on that student's device; students who prefer silent reading can toggle **Captions Only**.
- **Student-Only Learning Tools (`Ask AI Quietly` & `Study Deck`)**: Students can ask the AI companion discreet clarifying questions in their native language (`POST /api/ask-context`) without interrupting class. Their offline **Study Deck** now populates automatically during live classes whenever vocabulary terms or cultural notes are detected (`Auto-Save Live Class`, enabled by default and toggleable), and students can also bookmark norms from the **Cultural Atlas**, add custom notes, or load the **Starter Academic Pack** before class. Authenticated instructors see a focused **Broadcast Studio** and **Student Comprehension Preview** without student study clutter.

### Progressive Web App (PWA) Capabilities
- Configured via `vite-plugin-pwa` with `standalone` display mode, custom SVG + 192px / 512px / maskable PNG icons, and `apple-touch-icon.png` for iOS Safari.
- In-app install trigger (`PWAInstallButton`) supporting Chromium `beforeinstallprompt` and guided iOS Safari instructions.
- Offline status notice (`OfflineIndicator`) and local `localStorage` persistence for the **Study Deck** (with live auto-capture, Starter Academic Pack, custom card entry, Practice Recall mode, offline Web Speech pronunciation fallback, and Markdown export).

---

## 5. Project Structure

```text
├── server.ts                          # Express + Vite middleware + Firebase ID token check + WS room broadcaster
├── firebase-applet-config.json        # Provisioned Firebase project & database configuration
├── firebase-blueprint.json            # Firestore schema & collection blueprint
├── firestore.rules                    # Hardened Firestore security rules (validated via ESLint)
├── security_spec.md                   # Firestore invariants & adversarial test payloads
├── eslint.config.mjs                  # ESLint flat config with @firebase/eslint-plugin-security-rules
├── vite.config.ts                     # Vite + VitePWA manifest & Workbox caching
├── public/                            # PWA icons (icon.svg, 192x192, 512x512, maskable, apple-touch-icon)
├── docs/
│   └── METHODOLOGY.md                 # Detailed HCI research methodology & evaluation instruments
├── AGENTS.md                          # Engineering & AI agent conventions
├── README.md                          # Project goals, research framing, and setup guide
└── src/
    ├── App.tsx                        # Student Listener (Class Code) & Instructor Studio (Verified Mic) workspace
    ├── main.tsx                       # Entry point with ErrorBoundary & PWA service worker registration
    ├── firebase.ts                    # Firebase Auth, Firestore classroom helpers & structured error wrapper
    ├── index.css                      # Tailwind v4 theme, fonts, light/dark custom-variant
    ├── types/classroom.ts             # Shared TypeScript interfaces
    ├── data/classroomScenarios.ts     # Cross-cultural classroom scenario prompts for instructor demos
    ├── hooks/
    │   ├── useClassroomSession.ts     # Teacher mic WS streamer + student room listener & audio queue
    │   ├── usePWAInstall.ts           # Installability detection & prompt controller
    │   └── useOnlineStatus.ts         # Network connectivity state
    └── components/
        ├── VocabularyCulturalPanel.tsx # Real-time translation, vocabulary, cultural notes & silent Q&A
        ├── StudyDeckView.tsx          # Offline study deck, recall mode & Markdown export
        ├── CulturalAtlasView.tsx      # Host-country academic norms & live phrase decoder
        ├── ErrorBoundary.tsx          # React error boundary for Firestore/runtime failures
        ├── PWAInstallButton.tsx       # In-app install trigger & iOS guide modal
        └── OfflineIndicator.tsx       # Non-intrusive offline status notice
```

---

## 6. Local Development & Verification

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Environment Configuration**:
   Ensure `GEMINI_API_KEY` is configured in your environment secrets (handled automatically in AI Studio **Settings > Secrets**).
3. **Run development server** (Express + Vite + WebSocket on port `3000`):
   ```bash
   npm run dev
   ```
4. **Verify TypeScript, Firestore Rules, and Production Build**:
   ```bash
   npm run lint
   npx eslint firestore.rules
   npm run build
   ```
