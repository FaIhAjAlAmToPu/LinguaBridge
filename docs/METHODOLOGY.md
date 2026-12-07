# HCI Research Methodology — LinguaBridge

This document details the research protocol, experimental design, comprehension taxonomy, and ethical safeguards guiding the **LinguaBridge** study on real-time multilingual and cross-cultural classroom comprehension aids.

> Note: The LinguaBridge web application UI is intentionally kept free of research instrumentation screens so participants experience a natural, distraction-free classroom tool. All research procedures are conducted externally using this protocol.

---

## 1. Target Classroom Contexts

International higher education frequently pairs students and instructors across different linguistic and national backgrounds:

1. **Foreign Student + Native Host-Country Instructor** (e.g., a Colombian student in a US seminar encountering fast idiomatic speech and indirect grading expectations).
2. **Foreign Student + Foreign / Multilingual Instructor** (e.g., a Japanese student in a UK robotics lab taught by an Indian visiting lecturer, or a Brazilian student in a Berlin lecture delivered by a French scholar in German).
3. **Code-Switching Studio / Seminar Environments** (e.g., an English-speaking student in a Tokyo design critique combining Japanese syntax with katakana technical loanwords).

Unlike single-user captioning tools, LinguaBridge models the **real classroom broadcast topology** with minimal visual clutter:
- **Student-First Zero-Clutter Entry**: Opening the app presents guests directly with a focused 6-character **Class Code** (`^[A-Z0-9]{6}$`) join card and language selector—never exposing instructor controls or role toggles to students.
- **Single Authenticated Speaker (Instructor)**: Only after signing in via Google Authentication can an instructor open the **Broadcast Studio** (with a read-only **Student Comprehension Preview** and **Cultural Atlas**, excluding student-only **Study Deck** and **Ask AI Quietly** tools) and broadcast audio from their own device, eliminating multi-microphone crosstalk and preserving classroom floor control.

---

## 2. Conceptual Model: Four Layers of Comprehension Scaffolding

LinguaBridge structures live classroom comprehension across four cognitive layers:

1. **Verbatim & Translated Layer** (`speakerText`, `nativeTranslation`): Anchors attention when accent, speaking rate, or room acoustics cause missed words.
2. **Plain Classroom Register** (`simplifiedClassroomText`): Restates dense idioms or convoluted phrasing in clear instructional language so students continue building host-language academic fluency.
3. **Lexical Scaffolding Layer** (`vocabulary[]`): Captures up to 4 domain-critical or idiomatic terms per utterance with IPA/phonetic guides, contextual meanings, native equivalents, and on-demand pronunciation audio.
4. **Pragmatic & Cultural Context Layer** (`pragmaticIntent`, `pragmaticExplanation`, `culturalNotes[]`): Categorizes communicative intent and surfaces host-country academic norms across four taxonomy categories:
   - **Academic Norm** (e.g., office hours, seminar *zemi* preparation, *Sprechstunde* autonomy)
   - **Cross-Cultural Pragmatics** (e.g., softened US directives, UK dry understatement, German direct critique)
   - **Institutional Policy** (e.g., IRB review, grading curves, reading week)
   - **Local Idiom & Metaphor** (e.g., *"table the debate"*, *"sanity-check"*, *"chasing marks"*)

---

## 3. Experimental Design & Evaluation Protocol

### Study 1: Controlled Within-Subjects Lab Trial
- **Sample Size**: $N = 24\text{–}32$ international university students across STEM, Design/HCI, and Humanities.
- **Independent Variable**: Interface Condition (counterbalanced via Latin Square):
  - **Condition A (Control)**: Verbatim live transcript broadcast only.
  - **Condition B (Treatment)**: LinguaBridge full scaffolding (live transcript + optional translated audio + vocabulary & cultural context cards + student-private **Ask AI Quietly** clarifier).
- **Stimuli**: Standardized 8–10 minute simulated classroom broadcasts delivered by an authenticated instructor role across native, non-native accented, and code-switching scenarios (aligned with `src/data/classroomScenarios.ts`).
- **Dependent Variables**:
  1. **Literal & Pragmatic Comprehension Score**: Post-lecture quiz assessing both factual retention and accurate interpretation of indirect instructor expectations (e.g., required vs. optional tasks).
  2. **Extraneous Cognitive Load**: Raw **NASA-TLX** subscales (Mental Demand, Temporal Demand, Effort, Frustration).
  3. **Glance & Distraction Cost**: Self-reported visual distraction and time spent switching to external translation/dictionary apps.
  4. **Usability & Classroom Comfort**: **System Usability Scale (SUS)** and Likert ratings on perceived social comfort.

### Study 2: Two-Week Longitudinal Classroom Deployment (PWA Field Trial)
- **Setup**: Participating instructors sign in with Google Authentication, create a Class Code per course, and share the join code/URL with enrolled international students.
- **Usage**: Students install LinguaBridge as a standalone PWA on mobile or laptop, follow lectures silently (or with headphones for translated audio), and review vocabulary/cultural notes automatically captured from live lectures—or bookmarked from the **Cultural Atlas**—offline in their **Study Deck**.
- **Qualitative Collection**: Weekly semi-structured reflection diaries and end-of-study interviews examining critical incidents where pragmatic or cultural decoding changed how a student acted in class or office hours.

---

## 4. Ethical & Privacy Safeguards

- **Verified Instructor Floor Control**: Teacher microphone broadcast and audio uploads require verified Google Authentication (`email_verified == true`) and room ownership matching `teacherUid` in both Firestore rules and server-side `verifyIdToken()` checks.
- **No Persistent Raw Audio Storage**: Instructor 16 kHz PCM audio streams are forwarded to the live speech transcription session and discarded on disconnect.
- **Student Anonymity by Default**: Students join Class Code rooms without creating accounts or exposing personal email addresses. Saved Study Deck cards remain strictly local (`localStorage`) on each student's device.

---

## 5. Planned Data Analysis

- **Quantitative**: Paired t-tests or Wilcoxon signed-rank tests (guided by Shapiro-Wilk normality checks) comparing Condition A vs. Condition B on comprehension accuracy, pragmatic task recognition, and NASA-TLX workload.
- **Qualitative**: Reflexive thematic analysis (Braun & Clarke) of field diaries and interviews focusing on *accent fatigue*, *pragmatic confidence*, *classroom etiquette*, and *offline study-deck retention*.
