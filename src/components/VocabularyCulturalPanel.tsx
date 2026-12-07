import React, { useState } from 'react';
import { Bookmark, BookmarkCheck, HelpCircle, Loader2, Send, Volume2 } from 'lucide-react';
import {
  ClassroomConfig,
  CulturalNote,
  SavedCulturalCard,
  SavedVocabCard,
  TranscriptSegment,
  VocabularyAid,
} from '../types/classroom';

interface VocabularyCulturalPanelProps {
  mode?: 'student' | 'teacher';
  segment: TranscriptSegment | null;
  recentTranscript: string;
  config: ClassroomConfig;
  savedVocab: SavedVocabCard[];
  savedCultural: SavedCulturalCard[];
  onToggleSaveVocab: (vocab: VocabularyAid, sourceSentence: string) => void;
  onToggleSaveCultural: (note: CulturalNote, sourceSentence: string) => void;
  onPlaySpeech: (text: string, id: string) => void;
  playingSpeechId: string | null;
}

export const VocabularyCulturalPanel: React.FC<VocabularyCulturalPanelProps> = ({
  mode = 'student',
  segment,
  recentTranscript,
  config,
  savedVocab,
  savedCultural,
  onToggleSaveVocab,
  onToggleSaveCultural,
  onPlaySpeech,
  playingSpeechId,
}) => {
  const isTeacherMode = mode === 'teacher';
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaAnswer, setQaAnswer] = useState<string | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);

  const handleAskContext = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || asking) return;
    setAsking(true);
    setQaError(null);

    try {
      const res = await fetch('/api/ask-context', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          recentTranscript,
          studentLanguage: config.studentLanguage,
          hostCountry: config.hostCountry,
          courseDomain: config.courseDomain,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not retrieve context answer.');
      }
      setQaAnswer(data.answer);
      setQuestion('');
    } catch (err) {
      setQaError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setAsking(false);
    }
  };

  const analysis = segment?.analysis;

  return (
    <aside className="flex flex-col gap-5 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-baseline justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            {isTeacherMode ? 'Student Comprehension Preview' : 'Comprehension & Cultural Aid'}
          </h2>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {segment
              ? `Segment ${segment.timestamp} · ${analysis?.detectedLanguage ?? config.teacherLanguage}`
              : isTeacherMode
              ? 'Speak or broadcast a line to preview what students receive'
              : 'Select a lecture segment to inspect'}
          </p>
        </div>
        {analysis && (
          <button
            type="button"
            onClick={() => onPlaySpeech(analysis.nativeTranslation, `seg-trans-${segment?.id}`)}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            {playingSpeechId === `seg-trans-${segment?.id}` ? 'Playing...' : 'Hear Meaning'}
          </button>
        )}
      </div>

      {!segment && (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-sm leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
          {isTeacherMode
            ? 'Start speaking, upload an audio clip, or broadcast a sample line on the left to preview the vocabulary definitions, pragmatic cues, and cultural notes delivered to students.'
            : 'Once your instructor speaks, tap any transcript segment to inspect vocabulary phonetics, pragmatic intent, and host-country cultural notes.'}
        </div>
      )}

      {segment?.isAnalyzing && (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
          <span>Analyzing vocabulary, pragmatic intent, and cultural references...</span>
        </div>
      )}

      {segment?.error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          {segment.error}
        </div>
      )}

      {analysis && segment && (
        <div className="space-y-6">
          {/* Native Translation & Plain Register */}
          <section className="space-y-3">
            <div>
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                Meaning in {config.studentLanguage}
              </p>
              <p className="mt-1 text-[15px] leading-relaxed font-medium text-slate-900 dark:text-slate-100">
                {analysis.nativeTranslation}
              </p>
            </div>
            <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Plain Classroom Restatement · {analysis.pragmaticIntent}
              </p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {analysis.simplifiedClassroomText}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                <strong className="font-semibold text-slate-800 dark:text-slate-200">Pragmatic Cue:</strong>{' '}
                {analysis.pragmaticExplanation}
              </p>
            </div>
          </section>

          {/* Vocabulary Scaffolding */}
          <section className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Key Vocabulary ({analysis.vocabulary.length})
              </h3>
              <span className="text-xs text-slate-500 dark:text-slate-400">Tap speaker to hear</span>
            </div>

            {analysis.vocabulary.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No specialized or idiomatic terms flagged in this segment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {analysis.vocabulary.map((item) => {
                  const isSaved = savedVocab.some(
                    (v) => v.term.toLowerCase() === item.term.toLowerCase()
                  );
                  const speechId = `vocab-${segment.id}-${item.term}`;
                  return (
                    <div key={item.term} className="py-3 first:pt-1 last:pb-1">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-baseline gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {item.term}
                            </span>
                            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                              {item.phonetic}
                            </span>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              · {item.partOfSpeech}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-medium text-teal-700 dark:text-teal-400">
                            {item.nativeEquivalent}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPlaySpeech(`${item.term}. ${item.exampleInClass}`, speechId)}
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                            aria-label={`Pronounce ${item.term}`}
                            title="Hear pronunciation"
                          >
                            <Volume2
                              className={`h-4 w-4 ${playingSpeechId === speechId ? 'text-blue-600 dark:text-blue-400' : ''}`}
                            />
                          </button>
                          {!isTeacherMode && (
                            <button
                              type="button"
                              onClick={() => onToggleSaveVocab(item, segment.speakerText)}
                              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                              aria-label={isSaved ? `Remove ${item.term} from deck` : `Save ${item.term} to deck`}
                              title={isSaved ? 'Saved to Study Deck' : 'Save to Study Deck'}
                            >
                              {isSaved ? (
                                <BookmarkCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                              ) : (
                                <Bookmark className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.contextualMeaning}
                      </p>
                      <p className="mt-1 text-xs italic text-slate-500 dark:text-slate-400">
                        “{item.exampleInClass}”
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Cultural & Academic Context Notes */}
          <section className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Cultural &amp; Academic Context ({analysis.culturalNotes.length})
            </h3>
            {analysis.culturalNotes.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No host-country cultural hurdles detected in this statement.
              </p>
            ) : (
              <div className="space-y-3">
                {analysis.culturalNotes.map((note) => {
                  const isSaved = savedCultural.some(
                    (c) => c.title.toLowerCase() === note.title.toLowerCase()
                  );
                  const speechId = `cult-${segment.id}-${note.title}`;
                  return (
                    <div
                      key={note.title}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                            {note.category} · {config.hostCountry}
                          </p>
                          <h4 className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                            {note.title}
                          </h4>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              onPlaySpeech(`${note.title}. ${note.explanation} ${note.classroomTip}`, speechId)
                            }
                            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                            aria-label={`Listen to cultural note ${note.title}`}
                          >
                            <Volume2
                              className={`h-4 w-4 ${playingSpeechId === speechId ? 'text-blue-600 dark:text-blue-400' : ''}`}
                            />
                          </button>
                          {!isTeacherMode && (
                            <button
                              type="button"
                              onClick={() => onToggleSaveCultural(note, segment.speakerText)}
                              className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                              aria-label={isSaved ? 'Remove cultural note' : 'Save cultural note'}
                            >
                              {isSaved ? (
                                <BookmarkCheck className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                              ) : (
                                <Bookmark className="h-4 w-4" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {note.explanation}
                      </p>
                      <p className="mt-2 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                        <strong className="font-semibold">Classroom Tip:</strong> {note.classroomTip}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Silent Mid-Lecture AI Clarifier (Student only) */}
      {!isTeacherMode && (
        <section className="border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
            <HelpCircle className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            <span>Ask AI Quietly (Private to You)</span>
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Clarify a confusing phrase or academic expectation in {config.studentLanguage} without interrupting class.
          </p>
          <form onSubmit={handleAskContext} className="mt-2.5 flex gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="e.g., Is this required for Friday?"
              className="min-h-[42px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200"
              aria-label="Ask AI clarifier"
            >
              {asking ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
            </button>
          </form>
          {qaError && <p className="mt-2 text-xs text-red-600 dark:text-red-400">{qaError}</p>}
          {qaAnswer && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {qaAnswer}
            </div>
          )}
        </section>
      )}
    </aside>
  );
};
