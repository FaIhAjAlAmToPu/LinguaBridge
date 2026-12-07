import React, { useMemo, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Compass,
  Download,
  Eye,
  EyeOff,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { SavedCulturalCard, SavedVocabCard } from '../types/classroom';

interface StudyDeckViewProps {
  savedVocab: SavedVocabCard[];
  savedCultural: SavedCulturalCard[];
  autoSaveDeck: boolean;
  onToggleAutoSaveDeck: () => void;
  onLoadStarterPack: () => void;
  onAddCustomCard: (card: {
    kind: 'vocab' | 'cultural';
    title: string;
    subtitle: string;
    meaning: string;
    tipOrExample: string;
  }) => void;
  onRemoveVocab: (id: string) => void;
  onRemoveCultural: (id: string) => void;
  onClearDeck: () => void;
  onOpenAtlas: () => void;
  onPlaySpeech: (text: string, id: string) => void;
  playingSpeechId: string | null;
}

export const StudyDeckView: React.FC<StudyDeckViewProps> = ({
  savedVocab,
  savedCultural,
  autoSaveDeck,
  onToggleAutoSaveDeck,
  onLoadStarterPack,
  onAddCustomCard,
  onRemoveVocab,
  onRemoveCultural,
  onClearDeck,
  onOpenAtlas,
  onPlaySpeech,
  playingSpeechId,
}) => {
  const [filter, setFilter] = useState<'all' | 'vocab' | 'cultural'>('all');
  const [query, setQuery] = useState('');
  const [quizMode, setQuizMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showAddForm, setShowAddForm] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const [newKind, setNewKind] = useState<'vocab' | 'cultural'>('vocab');
  const [newTitle, setNewTitle] = useState('');
  const [newSubtitle, setNewSubtitle] = useState('');
  const [newMeaning, setNewMeaning] = useState('');
  const [newTipOrExample, setNewTipOrExample] = useState('');

  const filteredVocab = useMemo(() => {
    if (filter === 'cultural') return [];
    const q = query.trim().toLowerCase();
    if (!q) return savedVocab;
    return savedVocab.filter(
      (v) =>
        v.term.toLowerCase().includes(q) ||
        v.contextualMeaning.toLowerCase().includes(q) ||
        v.nativeEquivalent.toLowerCase().includes(q)
    );
  }, [filter, query, savedVocab]);

  const filteredCultural = useMemo(() => {
    if (filter === 'vocab') return [];
    const q = query.trim().toLowerCase();
    if (!q) return savedCultural;
    return savedCultural.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.explanation.toLowerCase().includes(q) ||
        c.classroomTip.toLowerCase().includes(q)
    );
  }, [filter, query, savedCultural]);

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newMeaning.trim()) return;
    onAddCustomCard({
      kind: newKind,
      title: newTitle.trim(),
      subtitle: newSubtitle.trim(),
      meaning: newMeaning.trim(),
      tipOrExample: newTipOrExample.trim(),
    });
    setNewTitle('');
    setNewSubtitle('');
    setNewMeaning('');
    setNewTipOrExample('');
    setShowAddForm(false);
  };

  const handleExportMarkdown = () => {
    const lines = [
      '# LinguaBridge Offline Study Deck',
      '',
      `Exported: ${new Date().toISOString()}`,
      '',
      '## Saved Vocabulary',
      '',
      ...savedVocab.map(
        (v) =>
          `### ${v.term} (${v.phonetic}) — ${v.nativeEquivalent}\n- **Part of Speech:** ${v.partOfSpeech}\n- **Course:** ${v.courseDomain}\n- **Meaning:** ${v.contextualMeaning}\n- **Lecture Context:** "${v.sourceSentence}"\n`
      ),
      '## Cultural & Academic Context Notes',
      '',
      ...savedCultural.map(
        (c) =>
          `### ${c.title} (${c.category} · ${c.hostCountry})\n- **Explanation:** ${c.explanation}\n- **Classroom Tip:** ${c.classroomTip}\n- **Trigger Utterance:** "${c.sourceSentence}"\n`
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `linguabridge-study-deck-${new Date().toISOString().slice(0, 10)}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalCount = savedVocab.length + savedCultural.length;

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-6 md:flex-row md:items-end dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 md:text-3xl dark:text-white">
            Offline Vocabulary &amp; Cultural Study Deck
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            {savedVocab.length} vocabulary cards · {savedCultural.length} cultural notes · Cached locally on your device for offline review
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onToggleAutoSaveDeck}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              autoSaveDeck
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-emerald-500/70 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
            title="Automatically save vocabulary and cultural notes detected during live classes"
          >
            <Check className={`h-3.5 w-3.5 ${autoSaveDeck ? 'opacity-100' : 'opacity-35'}`} />
            {autoSaveDeck ? 'Auto-Save Live Class: On' : 'Auto-Save Live Class: Off'}
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Card
          </button>

          <button
            type="button"
            disabled={totalCount === 0}
            onClick={() => setQuizMode((prev) => !prev)}
            className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 ${
              quizMode
                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {quizMode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            {quizMode ? 'Recall Mode Active' : 'Practice Recall'}
          </button>

          <button
            type="button"
            disabled={totalCount === 0}
            onClick={handleExportMarkdown}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export Study Pack
          </button>

          {totalCount > 0 && (
            <button
              type="button"
              onClick={() => {
                if (!confirmClear) {
                  setConfirmClear(true);
                  window.setTimeout(() => setConfirmClear(false), 3000);
                  return;
                }
                setConfirmClear(false);
                onClearDeck();
              }}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                confirmClear
                  ? 'border-red-600 bg-red-600 text-white hover:bg-red-700'
                  : 'border-slate-300 bg-white text-slate-600 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-red-950/50 dark:hover:text-red-300'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmClear ? 'Confirm Clear?' : 'Clear'}
            </button>
          )}
        </div>
      </div>

      {/* Inline Custom Card Composer */}
      {showAddForm && (
        <form
          onSubmit={handleCreateCustom}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Add a Personal Vocabulary or Cultural Note
            </h2>
            <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(['vocab', 'cultural'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setNewKind(k)}
                  className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors ${
                    newKind === k
                      ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {k === 'vocab' ? 'Vocabulary Term' : 'Cultural Note'}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {newKind === 'vocab' ? 'Term or Idiom' : 'Cultural Norm Title'}
              </span>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={newKind === 'vocab' ? 'e.g., Ecological validity' : 'e.g., Seminar cold-calling'}
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {newKind === 'vocab' ? 'Native Equivalent / Phonetic' : 'Category (e.g., Academic Norm)'}
              </span>
              <input
                type="text"
                value={newSubtitle}
                onChange={(e) => setNewSubtitle(e.target.value)}
                placeholder={newKind === 'vocab' ? 'e.g., Validez ecológica' : 'e.g., Cross-Cultural Pragmatics'}
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {newKind === 'vocab' ? 'Contextual Meaning' : 'Explanation'}
              </span>
              <input
                type="text"
                required
                value={newMeaning}
                onChange={(e) => setNewMeaning(e.target.value)}
                placeholder="Write a clear explanation in your own words..."
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {newKind === 'vocab' ? 'Class Example (optional)' : 'Practical Classroom Tip (optional)'}
              </span>
              <input
                type="text"
                value={newTipOrExample}
                onChange={(e) => setNewTipOrExample(e.target.value)}
                placeholder="How to use or respond in class..."
                className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
              />
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[38px] rounded-lg border border-slate-300 px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
            >
              <BookmarkPlus className="h-3.5 w-3.5" />
              Save to Offline Deck
            </button>
          </div>
        </form>
      )}

      {/* Controls Bar */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1 dark:bg-slate-800/80">
          {(['all', 'vocab', 'cultural'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`min-h-[36px] rounded-md px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                filter === tab
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tab === 'all' ? 'All Cards' : tab === 'vocab' ? 'Vocabulary' : 'Cultural Notes'}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter saved terms or notes..."
            className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {totalCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 sm:p-10 dark:border-slate-700 dark:bg-slate-900">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              No saved cards yet — here is how your Study Deck fills up
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {autoSaveDeck
                ? 'Auto-Save is active: as soon as you join a Live Class and your teacher speaks, every detected vocabulary term and cultural note is automatically cached here for offline study.'
                : 'Auto-Save is off: tap the bookmark icon on any live lecture card or Cultural Atlas guide to save it here for offline review.'}
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onLoadStarterPack}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap"
              >
                <Sparkles className="h-4 w-4" />
                Load Starter Academic Pack (6 cards)
              </button>

              <button
                type="button"
                onClick={onOpenAtlas}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Compass className="h-4 w-4" />
                Save from Cultural Atlas
              </button>

              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Plus className="h-4 w-4" />
                Add Custom Card
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filteredVocab.map((card) => {
            const isHidden = quizMode && !revealedIds[card.id];
            const speechId = `deck-vocab-${card.id}`;
            return (
              <article
                key={card.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Vocabulary · {card.partOfSpeech} · {card.courseDomain}
                      </p>
                      <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                        {card.term}
                      </h3>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {card.phonetic}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onPlaySpeech(`${card.term}. ${card.exampleInClass}`, speechId)}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        aria-label={`Play ${card.term}`}
                      >
                        <Volume2
                          className={`h-4 w-4 ${playingSpeechId === speechId ? 'text-blue-600 dark:text-blue-400' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveVocab(card.id)}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        aria-label={`Delete ${card.term}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isHidden ? (
                    <button
                      type="button"
                      onClick={() => toggleReveal(card.id)}
                      className="mt-4 w-full min-h-[44px] rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    >
                      Tap to reveal meaning &amp; native equivalent
                    </button>
                  ) : (
                    <div className="mt-4 space-y-2">
                      <p className="text-sm font-semibold text-teal-700 dark:text-teal-400">
                        {card.nativeEquivalent}
                      </p>
                      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {card.contextualMeaning}
                      </p>
                      <p className="text-xs italic text-slate-500 dark:text-slate-400">
                        “{card.sourceSentence}”
                      </p>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {filteredCultural.map((note) => {
            const isHidden = quizMode && !revealedIds[note.id];
            const speechId = `deck-cult-${note.id}`;
            return (
              <article
                key={note.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        Cultural Note · {note.category} · {note.hostCountry}
                      </p>
                      <h3 className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                        {note.title}
                      </h3>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onPlaySpeech(`${note.title}. ${note.explanation} ${note.classroomTip}`, speechId)
                        }
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        aria-label={`Play cultural note ${note.title}`}
                      >
                        <Volume2
                          className={`h-4 w-4 ${playingSpeechId === speechId ? 'text-blue-600 dark:text-blue-400' : ''}`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveCultural(note.id)}
                        className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        aria-label={`Delete ${note.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {isHidden ? (
                    <button
                      type="button"
                      onClick={() => toggleReveal(note.id)}
                      className="mt-4 w-full min-h-[44px] rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
                    >
                      Tap to reveal cultural explanation &amp; classroom tip
                    </button>
                  ) : (
                    <div className="mt-4 space-y-2">
                      <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {note.explanation}
                      </p>
                      <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                        <strong className="font-semibold">Classroom Tip:</strong> {note.classroomTip}
                      </p>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
