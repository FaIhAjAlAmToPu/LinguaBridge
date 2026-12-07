import React, { useState } from 'react';
import { Bookmark, BookmarkCheck, Globe, Loader2, Search, Volume2 } from 'lucide-react';
import { ClassroomConfig, CulturalNote, SavedCulturalCard } from '../types/classroom';

interface CulturalAtlasViewProps {
  isTeacher?: boolean;
  config: ClassroomConfig;
  savedCultural?: SavedCulturalCard[];
  onToggleSaveCultural?: (note: CulturalNote, sourceSentence: string, hostCountryOverride?: string) => void;
  onPlaySpeech: (text: string, id: string) => void;
  playingSpeechId: string | null;
}

interface CountryGuide {
  country: string;
  norms: Array<{
    title: string;
    category: string;
    summary: string;
    studentAction: string;
  }>;
}

const COUNTRY_GUIDES: CountryGuide[] = [
  {
    country: 'United States',
    norms: [
      {
        title: 'Indirect Politeness in Critiques ("You might want to...")',
        category: 'Cross-Cultural Pragmatics',
        summary:
          'US professors frequently soften directives as suggestions ("I would consider...", "Maybe revisit...") to preserve egalitarian rapport.',
        studentAction:
          'Treat softened phrasing from an instructor or advisor as an actionable expectation rather than an optional remark.',
      },
      {
        title: 'Office Hours & Participation Norms',
        category: 'Academic Culture',
        summary:
          'Visiting office hours is not a sign of weakness; instructors expect proactive students to clarify rubrics, drafts, and grading curves.',
        studentAction:
          'Bring 2–3 specific questions to office hours early in the semester before midterms.',
      },
    ],
  },
  {
    country: 'United Kingdom',
    norms: [
      {
        title: 'Understatement & Dry Academic Feedback',
        category: 'Cross-Cultural Pragmatics',
        summary:
          'Phrases like "a bit thin on methodology" or "not entirely convincing" often signal a serious structural flaw in coursework.',
        studentAction:
          'Read understated critique carefully and ask during tutorial hours which specific evidence or citation is missing.',
      },
      {
        title: 'Independent Reading vs. Lecture Coverage',
        category: 'Academic Culture',
        summary:
          'UK degree programs expect substantial independent reading outside lectures; exam rubrics reward critical synthesis over lecture memorization.',
        studentAction:
          'Prioritize the seminar reading list and compare two opposing authors in essays.',
      },
    ],
  },
  {
    country: 'Japan',
    norms: [
      {
        title: 'Seminars (Zemi) & Consensus Building',
        category: 'Academic Culture',
        summary:
          'Laboratory seminars (研究室 / ゼミ) function as close-knit research communities where peer feedback and preparation before speaking matter deeply.',
        studentAction:
          'Share interim slides or field notes in advance and frame disagreements gently as exploratory questions.',
      },
      {
        title: 'Loanword (Katakana) Technical Vocabulary',
        category: 'Linguistic Bridge',
        summary:
          'Design and engineering classes blend Japanese grammar with adapted English loanwords (e.g., アフォーダンス affordance, ブラッシュアップ refine).',
        studentAction:
          'Verify whether a katakana term carries a narrower studio meaning than its original English root.',
      },
    ],
  },
  {
    country: 'Germany',
    norms: [
      {
        title: 'Direct Argumentation & Academic Debate',
        category: 'Cross-Cultural Pragmatics',
        summary:
          'Instructors and peers often challenge arguments directly without softening phrases; this signals intellectual engagement, not personal hostility.',
        studentAction:
          'Separate critique of a thesis from personal rapport, and defend your evidence calmly.',
      },
      {
        title: 'Sprechstunde & Self-Directed Deadlines',
        category: 'Institutional Norm',
        summary:
          'University seminars emphasize autonomy—students manage exam registration and reading groups independently unless they book Sprechstunde.',
        studentAction:
          'Check module handbook (Modulhandbuch) deadlines and sign up early for Sprechstunde slots.',
      },
    ],
  },
];

export const CulturalAtlasView: React.FC<CulturalAtlasViewProps> = ({
  isTeacher = false,
  config,
  savedCultural = [],
  onToggleSaveCultural,
  onPlaySpeech,
  playingSpeechId,
}) => {
  const [selectedCountry, setSelectedCountry] = useState<string>(
    COUNTRY_GUIDES.some((g) => g.country === config.hostCountry) ? config.hostCountry : 'United States'
  );
  const [customPhrase, setCustomPhrase] = useState('');
  const [lookupResult, setLookupResult] = useState<string | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const activeGuide = COUNTRY_GUIDES.find((g) => g.country === selectedCountry) ?? COUNTRY_GUIDES[0];

  const handleDecodePhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPhrase.trim() || lookupLoading) return;
    setLookupLoading(true);
    setLookupError(null);
    try {
      const res = await fetch('/api/ask-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: `Decode this classroom phrase or academic norm in ${selectedCountry}: "${customPhrase.trim()}". Explain the cultural intent, literal vs actual meaning, and how an international student should respond.`,
          studentLanguage: config.studentLanguage,
          hostCountry: selectedCountry,
          courseDomain: config.courseDomain,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not decode phrase.');
      setLookupResult(data.answer);
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  return (
    <section className="mx-auto max-w-6xl space-y-8">
      <div className="border-b border-slate-200 pb-6 dark:border-slate-800">
        <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
          Cross-Cultural Classroom Field Guide
        </p>
        <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 md:text-3xl dark:text-white">
          Host-Country Academic Norms &amp; Pragmatics Atlas
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          Reference unwritten academic expectations across host countries, or decode a confusing phrase you heard in class today.
        </p>
      </div>

      {/* Country Segmented Selector */}
      <div className="flex flex-wrap items-center gap-2">
        {COUNTRY_GUIDES.map((guide) => (
          <button
            key={guide.country}
            type="button"
            onClick={() => setSelectedCountry(guide.country)}
            className={`min-h-[40px] rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              selectedCountry === guide.country
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {guide.country}
          </button>
        ))}
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {activeGuide.norms.map((norm) => {
          const speechId = `atlas-${activeGuide.country}-${norm.title}`;
          return (
            <article
              key={norm.title}
              className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                    {norm.category} · {activeGuide.country}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                    {norm.title}
                  </h2>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onPlaySpeech(`${norm.title}. ${norm.summary} ${norm.studentAction}`, speechId)}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    aria-label={`Listen to ${norm.title}`}
                  >
                    <Volume2
                      className={`h-4 w-4 ${playingSpeechId === speechId ? 'text-blue-600 dark:text-blue-400' : ''}`}
                    />
                  </button>
                  {!isTeacher && onToggleSaveCultural && (() => {
                    const isSaved = savedCultural.some(
                      (c) => c.title.toLowerCase() === norm.title.toLowerCase()
                    );
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleSaveCultural(
                            {
                              title: norm.title,
                              category: norm.category,
                              explanation: norm.summary,
                              classroomTip: norm.studentAction,
                            },
                            `Cultural Atlas · ${activeGuide.country}`,
                            activeGuide.country
                          )
                        }
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        aria-label={isSaved ? `Remove ${norm.title} from Study Deck` : `Save ${norm.title} to Study Deck`}
                        title={isSaved ? 'Saved to Study Deck' : 'Save to Study Deck'}
                      >
                        {isSaved ? (
                          <BookmarkCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        ) : (
                          <Bookmark className="h-4 w-4" />
                        )}
                      </button>
                    );
                  })()}
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {norm.summary}
              </p>
              <p className="mt-3 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-800 dark:border-slate-800 dark:text-slate-200">
                <strong className="font-semibold">Practical Response:</strong> {norm.studentAction}
              </p>
            </article>
          );
        })}
      </div>

      {/* Interactive Phrase Decoder */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
          <Globe className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <h2>Decode an Unfamiliar Classroom Phrase or Custom ({selectedCountry})</h2>
        </div>
        <form onSubmit={handleDecodePhrase} className="mt-3 flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={customPhrase}
              onChange={(e) => setCustomPhrase(e.target.value)}
              placeholder='e.g., "Let us table that", "Office hours", "Reading week", "Zemi presentation"'
              className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={lookupLoading || !customPhrase.trim()}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {lookupLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Decode Context
          </button>
        </form>
        {lookupError && <p className="mt-3 text-xs text-red-600 dark:text-red-400">{lookupError}</p>}
        {lookupResult && (
          <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            {lookupResult}
          </div>
        )}
      </div>
    </section>
  );
};
