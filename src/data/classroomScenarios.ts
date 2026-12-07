import { ClassroomScenario } from '../types/classroom';

export const CLASSROOM_SCENARIOS: ClassroomScenario[] = [
  {
    id: 'us-hci-seminar',
    title: 'HCI Qualitative Methods Seminar (US University, German Professor)',
    hostCountry: 'United States',
    teacherProfile: 'Native German lecturer teaching in academic English',
    courseDomain: 'Human-Computer Interaction',
    studentLanguage: 'Spanish',
    studentLanguageCode: 'es',
    teacherLanguage: 'English',
    teacherLanguageCode: 'en-US',
    utterances: [
      "Alright folks, let's table the quantitative survey debate for now and unpack what ecological validity actually looks like in a contextual inquiry.",
      "Before Friday's critique, you might want to run your interview protocol by the IRB or at least sanity-check your consent script during office hours.",
      "Notice how the participant here is hedging—when someone says 'this layout is kind of interesting,' don't take it at face value; probe gently.",
    ],
  },
  {
    id: 'uk-engineering-lab',
    title: 'Robotics Studio Briefing (UK University, Indian Visiting Lecturer)',
    hostCountry: 'United Kingdom',
    teacherProfile: 'Indian English academic speaking rapidly in a lab studio',
    courseDomain: 'Embedded Systems & Robotics',
    studentLanguage: 'Japanese',
    studentLanguageCode: 'ja',
    teacherLanguage: 'English',
    teacherLanguageCode: 'en-GB',
    utterances: [
      "Right, kindly ensure your soldering rigs are properly earthed before you power up the microcontroller, otherwise you will fry the voltage regulator straightaway.",
      "For your coursework submission, we don't mark on a curve here, so aim to justify every trade-off in your bill of materials rather than simply chasing marks.",
      "If anyone is still stuck on the UART handshake, pop round during tutorial hours—no need to sit silently till reading week.",
    ],
  },
  {
    id: 'jp-design-crit',
    title: 'Interaction Design Critique (Tokyo Studio, Japanese Professor)',
    hostCountry: 'Japan',
    teacherProfile: 'Japanese professor mixing Japanese terms with English design loanwords',
    courseDomain: 'Service & Interaction Design',
    studentLanguage: 'English',
    studentLanguageCode: 'en',
    teacherLanguage: 'Japanese',
    teacherLanguageCode: 'ja-JP',
    utterances: [
      '今日のクリティークでは、UIの見た目よりも、まずユーザーが迷わないアフォーダンスと導線をしっかり検証していきましょう。',
      'このプロトタイプはコンセプトとしては面白いですが、実際の現場のコンテキストを考えると、もう少しブラッシュアップが必要かもしれませんね。',
      '次回のゼミまでに、フィールドワークの観察メモをKJ法で整理して共有フォルダにアップしておいてください。',
    ],
  },
  {
    id: 'de-sociology-lecture',
    title: 'Media & Society Lecture (Berlin University, French Guest Speaker)',
    hostCountry: 'Germany',
    teacherProfile: 'French scholar lecturing in German with idiomatic academic phrasing',
    courseDomain: 'Media Studies & Digital Culture',
    studentLanguage: 'Portuguese',
    studentLanguageCode: 'pt',
    teacherLanguage: 'German',
    teacherLanguageCode: 'de-DE',
    utterances: [
      'Wir müssen heute den Begriff der Öffentlichkeit nicht nur historisch betrachten, sondern auch die algorithmische Kuratierung kritisch hinterfragen.',
      'Für das Referat nächste Woche reicht eine bloße Zusammenfassung nicht aus—Sie sollten eine klare Forschungsfrage zuspitzen und zur Diskussion stellen.',
      'Falls Sie mit der Primärliteratur noch kämpfen, nutzen Sie ruhig die Sprechstunde oder bilden Sie kleine Lesegruppen im Seminar.',
    ],
  },
];

export const LANGUAGE_OPTIONS = [
  { label: 'Auto-detect', code: '' },
  { label: 'English', code: 'en-US' },
  { label: 'Spanish', code: 'es' },
  { label: 'Mandarin Chinese', code: 'zh' },
  { label: 'Japanese', code: 'ja' },
  { label: 'Korean', code: 'ko' },
  { label: 'French', code: 'fr' },
  { label: 'German', code: 'de' },
  { label: 'Portuguese', code: 'pt' },
  { label: 'Arabic', code: 'ar' },
  { label: 'Hindi', code: 'hi' },
  { label: 'Bengali', code: 'bn' },
  { label: 'Vietnamese', code: 'vi' },
];

export const STARTER_STUDY_VOCAB = [
  {
    term: 'Office hours',
    phonetic: '/ˈɔːfɪs ˌaʊərz/',
    partOfSpeech: 'noun phrase',
    contextualMeaning:
      'Scheduled weekly hours when an instructor or teaching assistant stays available for one-on-one student questions.',
    nativeEquivalent: 'Instructor consultation / Q&A hours',
    exampleInClass: 'Feel free to drop by my office hours if your draft hypothesis feels stuck.',
    courseDomain: 'University Essentials',
    sourceSentence: 'Starter Academic Pack · Host-Country Classroom Essentials',
  },
  {
    term: 'Table the debate',
    phonetic: '/ˈteɪbəl ðə dɪˈbeɪt/',
    partOfSpeech: 'idiom',
    contextualMeaning:
      'In US academic speech, to pause or postpone a discussion until later (in UK usage, it can mean introducing a topic now).',
    nativeEquivalent: 'Postpone discussion (US) / Present for discussion (UK)',
    exampleInClass: "Let's table the statistical debate for now and review the interview findings.",
    courseDomain: 'Academic Idioms',
    sourceSentence: 'Starter Academic Pack · Cross-Cultural Seminar Phrasing',
  },
  {
    term: 'Sanity-check',
    phonetic: '/ˈsænɪti tʃɛk/',
    partOfSpeech: 'verb / noun',
    contextualMeaning:
      'A quick informal check to confirm that an assumption, calculation, or study plan makes basic logical sense.',
    nativeEquivalent: 'Quick plausibility / logic check',
    exampleInClass: 'Sanity-check your survey wording with a classmate before sending it out.',
    courseDomain: 'Research & Studio Critiques',
    sourceSentence: 'Starter Academic Pack · Seminar & Lab Vocabulary',
  },
  {
    term: 'Hedging',
    phonetic: '/ˈhɛdʒɪŋ/',
    partOfSpeech: 'noun (pragmatics)',
    contextualMeaning:
      'Using cautious or indirect phrasing (like "kind of", "might want to", or "somewhat") to soften criticism or uncertainty.',
    nativeEquivalent: 'Softened / cautious indirect language',
    exampleInClass: 'Notice how the participant is hedging instead of criticizing the prototype directly.',
    courseDomain: 'Cross-Cultural Pragmatics',
    sourceSentence: 'Starter Academic Pack · Discourse & Critique Skills',
  },
] as const;

export const STARTER_STUDY_CULTURAL = [
  {
    title: 'Indirect Politeness in Directives ("You might want to...")',
    category: 'Cross-Cultural Pragmatics' as const,
    explanation:
      'In many English-speaking seminars, instructors soften required revisions as polite suggestions ("You might want to rethink...", "Consider adding...").',
    classroomTip:
      'Treat softened instructor advice on drafts or methods as an expected action item rather than an optional remark.',
    hostCountry: 'United States',
    sourceSentence: 'Starter Academic Pack · Host-Country Classroom Norms',
  },
  {
    title: 'Understatement in Written & Oral Feedback',
    category: 'Academic Norm' as const,
    explanation:
      'Comments such as "a bit brief on limitations" or "not wholly persuasive" often indicate a major gap that affects your grade.',
    classroomTip:
      'Follow up during tutorial or office hours to clarify exactly which evidence or citations will strengthen the argument.',
    hostCountry: 'United Kingdom',
    sourceSentence: 'Starter Academic Pack · Host-Country Classroom Norms',
  },
] as const;

