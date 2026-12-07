import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  BookOpen,
  Check,
  Compass,
  Copy,
  Headphones,
  Loader2,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  Moon,
  Play,
  Plus,
  Radio,
  Send,
  Sun,
  Upload,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CulturalAtlasView } from './components/CulturalAtlasView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { StudyDeckView } from './components/StudyDeckView';
import { VocabularyCulturalPanel } from './components/VocabularyCulturalPanel';
import {
  CLASSROOM_SCENARIOS,
  LANGUAGE_OPTIONS,
  STARTER_STUDY_CULTURAL,
  STARTER_STUDY_VOCAB,
} from './data/classroomScenarios';
import {
  auth,
  createClassroomSession,
  getClassroomByCode,
  listTeacherClassrooms,
  signInTeacherWithGoogle,
  signOutTeacher,
  updateClassroomSession,
} from './firebase';
import { useClassroomSession } from './hooks/useClassroomSession';
import {
  ClassroomConfig,
  ClassroomRecord,
  CulturalNote,
  SavedCulturalCard,
  SavedVocabCard,
  VocabularyAid,
} from './types/classroom';

type ActiveTab = 'live' | 'deck' | 'atlas';

const STORAGE_VOCAB_KEY = 'linguabridge_saved_vocab_v1';
const STORAGE_CULTURAL_KEY = 'linguabridge_saved_cultural_v1';
const STORAGE_AUTOSAVE_KEY = 'linguabridge_autosave_deck_v1';
const STORAGE_THEME_KEY = 'linguabridge_theme_v1';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('live');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  // Firebase Auth determines role automatically: signed-in = Instructor, guest = Student
  const [authReady, setAuthReady] = useState(false);
  const [teacherUser, setTeacherUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isTeacher = Boolean(teacherUser);

  // Teacher classroom management state
  const [teacherClassrooms, setTeacherClassrooms] = useState<ClassroomRecord[]>([]);
  const [activeTeacherClassroom, setActiveTeacherClassroom] = useState<ClassroomRecord | null>(null);
  const [newClassTitle, setNewClassTitle] = useState('HCI Seminar');
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Student join-by-code state
  const [joinCodeInput, setJoinCodeInput] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return (params.get('code') || '').toUpperCase().slice(0, 6);
  });
  const [joinedClassroom, setJoinedClassroom] = useState<ClassroomRecord | null>(null);
  const [joiningRoom, setJoiningRoom] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [studentAudioEnabled, setStudentAudioEnabled] = useState(true);
  const [copiedCode, setCopiedCode] = useState(false);

  const [config, setConfig] = useState<ClassroomConfig>({
    teacherLanguage: 'Auto-detect',
    teacherLanguageCode: '',
    teacherBackground: 'International or host-country instructor',
    studentLanguage: 'Spanish',
    studentLanguageCode: 'es',
    hostCountry: 'United States',
    courseDomain: 'Human-Computer Interaction',
  });

  const [manualUtterance, setManualUtterance] = useState('');
  const [isUploadingAudio, setIsUploadingAudio] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [playingSpeechId, setPlayingSpeechId] = useState<string | null>(null);
  const [activeScenarioId, setActiveScenarioId] = useState<string>(CLASSROOM_SCENARIOS[0].id);
  const [scenarioIndex, setScenarioIndex] = useState<number>(0);

  const [savedVocab, setSavedVocab] = useState<SavedVocabCard[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_VOCAB_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [savedCultural, setSavedCultural] = useState<SavedCulturalCard[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CULTURAL_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  const [autoSaveDeck, setAutoSaveDeck] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_AUTOSAVE_KEY);
      return raw === null ? true : raw === 'true';
    } catch {
      return true;
    }
  });

  const dismissedAutoKeysRef = useRef<Set<string>>(new Set());
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const {
    connectedRole,
    activeClassCode,
    isConnecting,
    isRoomLive,
    listenerCount,
    roomMeta,
    interimText,
    segments,
    selectedSegmentId,
    setSelectedSegmentId,
    sessionError,
    setSessionError,
    micLevel,
    startTeacherBroadcast,
    joinAsStudent,
    updateStudentPreferences,
    disconnect,
  } = useClassroomSession();

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem(STORAGE_THEME_KEY, 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_VOCAB_KEY, JSON.stringify(savedVocab));
    } catch {
      // Storage quota safeguard
    }
  }, [savedVocab]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CULTURAL_KEY, JSON.stringify(savedCultural));
    } catch {
      // Storage quota safeguard
    }
  }, [savedCultural]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_AUTOSAVE_KEY, String(autoSaveDeck));
    } catch {
      // Storage quota safeguard
    }
  }, [autoSaveDeck]);

  // Automatically populate student Study Deck as live lecture segments are analyzed
  useEffect(() => {
    if (isTeacher || connectedRole !== 'student' || !autoSaveDeck || segments.length === 0) {
      return;
    }

    const incomingVocab: SavedVocabCard[] = [];
    const incomingCultural: SavedCulturalCard[] = [];

    for (const seg of segments) {
      if (!seg.analysis) continue;
      for (const item of seg.analysis.vocabulary) {
        const key = `v:${item.term.trim().toLowerCase()}`;
        if (!dismissedAutoKeysRef.current.has(key)) {
          incomingVocab.push({
            ...item,
            id: `auto-v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            savedAt: new Date().toISOString(),
            courseDomain: roomMeta?.courseDomain || config.courseDomain,
            sourceSentence: seg.speakerText,
          });
        }
      }
      for (const note of seg.analysis.culturalNotes) {
        const key = `c:${note.title.trim().toLowerCase()}`;
        if (!dismissedAutoKeysRef.current.has(key)) {
          incomingCultural.push({
            ...note,
            id: `auto-c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            savedAt: new Date().toISOString(),
            hostCountry: roomMeta?.hostCountry || config.hostCountry,
            sourceSentence: seg.speakerText,
          });
        }
      }
    }

    if (incomingVocab.length > 0) {
      setSavedVocab((prev) => {
        const existing = new Set(prev.map((v) => v.term.trim().toLowerCase()));
        const additions: SavedVocabCard[] = [];
        for (const card of incomingVocab) {
          const norm = card.term.trim().toLowerCase();
          if (!existing.has(norm)) {
            existing.add(norm);
            additions.push(card);
          }
        }
        return additions.length > 0 ? [...additions, ...prev] : prev;
      });
    }

    if (incomingCultural.length > 0) {
      setSavedCultural((prev) => {
        const existing = new Set(prev.map((c) => c.title.trim().toLowerCase()));
        const additions: SavedCulturalCard[] = [];
        for (const card of incomingCultural) {
          const norm = card.title.trim().toLowerCase();
          if (!existing.has(norm)) {
            existing.add(norm);
            additions.push(card);
          }
        }
        return additions.length > 0 ? [...additions, ...prev] : prev;
      });
    }
  }, [
    autoSaveDeck,
    config.courseDomain,
    config.hostCountry,
    connectedRole,
    isTeacher,
    roomMeta?.courseDomain,
    roomMeta?.hostCountry,
    segments,
  ]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setTeacherUser(user);
      setAuthReady(true);
      if (user) {
        setJoinedClassroom(null);
        setActiveTab((prev) => (prev === 'deck' ? 'live' : prev));
      }
    });
    return unsubscribe;
  }, []);

  // Load authenticated teacher's classrooms
  useEffect(() => {
    if (!authReady || !teacherUser) {
      setTeacherClassrooms([]);
      setActiveTeacherClassroom(null);
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const list = await listTeacherClassrooms(teacherUser.uid);
        if (!cancelled) {
          setTeacherClassrooms(list);
          if (list[0]) {
            setActiveTeacherClassroom((prev) => prev ?? list[0]);
            setConfig((prev) => ({
              ...prev,
              teacherLanguage: list[0].teacherLanguage,
              teacherLanguageCode: list[0].teacherLanguageCode,
              teacherBackground: list[0].teacherBackground,
              hostCountry: list[0].hostCountry,
              courseDomain: list[0].courseDomain,
            }));
          }
        }
      } catch (err) {
        if (!cancelled) {
          setAuthError(err instanceof Error ? err.message : 'Unable to load your classrooms.');
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, teacherUser]);

  const handleJoinClassCode = useCallback(
    async (overrideCode?: string) => {
      const code = (overrideCode ?? joinCodeInput).trim().toUpperCase();
      if (!/^[A-Z0-9]{6}$/.test(code)) {
        setJoinError('Enter a valid 6-character Class Code (for example, AB3K9M).');
        return;
      }

      setJoiningRoom(true);
      setJoinError(null);

      try {
        const classroom = await getClassroomByCode(code);
        if (!classroom) {
          setJoinError(`No classroom found for code ${code}. Please double-check with your teacher.`);
          return;
        }

        setJoinedClassroom(classroom);
        setConfig((prev) => ({
          ...prev,
          teacherLanguage: classroom.teacherLanguage,
          teacherLanguageCode: classroom.teacherLanguageCode,
          teacherBackground: classroom.teacherBackground,
          hostCountry: classroom.hostCountry,
          courseDomain: classroom.courseDomain,
        }));

        joinAsStudent({
          classroom,
          studentLanguage: config.studentLanguage,
          audioEnabled: studentAudioEnabled,
        });
      } catch (err) {
        setJoinError(err instanceof Error ? err.message : 'Could not join classroom.');
      } finally {
        setJoiningRoom(false);
      }
    },
    [config.studentLanguage, joinAsStudent, joinCodeInput, studentAudioEnabled]
  );

  // Auto-join if ?code=XXXXXX is present in URL for guest/student visitors
  useEffect(() => {
    if (!authReady || teacherUser) return;
    const params = new URLSearchParams(window.location.search);
    const urlCode = (params.get('code') || '').trim().toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(urlCode) && !joinedClassroom) {
      void handleJoinClassCode(urlCode);
    }
  }, [authReady, teacherUser, joinedClassroom, handleJoinClassCode]);

  const handleTeacherSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    disconnect();
    try {
      await signInTeacherWithGoogle();
      setActiveTab('live');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleTeacherSignOut = async () => {
    disconnect();
    setActiveTeacherClassroom(null);
    await signOutTeacher();
  };

  const handleCreateClassroom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherUser || creatingRoom) return;
    setCreatingRoom(true);
    setAuthError(null);

    try {
      const created = await createClassroomSession(teacherUser, {
        title: newClassTitle.trim() || config.courseDomain,
        teacherLanguage: config.teacherLanguage,
        teacherLanguageCode: config.teacherLanguageCode,
        teacherBackground: config.teacherBackground,
        hostCountry: config.hostCountry,
        courseDomain: config.courseDomain,
      });
      setTeacherClassrooms((prev) => [created, ...prev]);
      setActiveTeacherClassroom(created);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to create classroom.');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleToggleTeacherBroadcast = async () => {
    if (!teacherUser || !activeTeacherClassroom) return;
    if (connectedRole === 'teacher' && activeClassCode === activeTeacherClassroom.classCode) {
      disconnect();
      await updateClassroomSession(activeTeacherClassroom.classCode, { isActive: false }).catch(
        () => {}
      );
      return;
    }

    setSessionError(null);
    try {
      const idToken = await teacherUser.getIdToken();
      await updateClassroomSession(activeTeacherClassroom.classCode, {
        isActive: true,
        teacherLanguage: config.teacherLanguage,
        teacherLanguageCode: config.teacherLanguageCode,
        teacherBackground: config.teacherBackground,
        hostCountry: config.hostCountry,
        courseDomain: config.courseDomain,
      }).catch(() => {});

      const updatedRoom: ClassroomRecord = {
        ...activeTeacherClassroom,
        teacherLanguage: config.teacherLanguage,
        teacherLanguageCode: config.teacherLanguageCode,
        teacherBackground: config.teacherBackground,
        hostCountry: config.hostCountry,
        courseDomain: config.courseDomain,
        isActive: true,
      };
      setActiveTeacherClassroom(updatedRoom);

      await startTeacherBroadcast({
        classroom: updatedRoom,
        idToken,
        previewLang: config.studentLanguage,
      });
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Unable to start classroom broadcast.');
    }
  };

  const handleBroadcastTextUtterance = async (textToSend: string) => {
    if (!teacherUser || !activeTeacherClassroom || !textToSend.trim()) return;
    setSessionError(null);
    try {
      const idToken = await teacherUser.getIdToken();
      const res = await fetch(`/api/classroom/${activeTeacherClassroom.classCode}/broadcast`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          text: textToSend.trim(),
          teacherName: activeTeacherClassroom.teacherName,
          teacherLanguage: config.teacherLanguage,
          teacherBackground: config.teacherBackground,
          hostCountry: config.hostCountry,
          courseDomain: config.courseDomain,
          teacherPreviewLang: config.studentLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to broadcast utterance.');
      }
    } catch (err) {
      setSessionError(err instanceof Error ? err.message : 'Broadcast failed.');
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualUtterance.trim()) return;
    const text = manualUtterance.trim();
    setManualUtterance('');
    void handleBroadcastTextUtterance(text);
  };

  const handleAudioFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !teacherUser || !activeTeacherClassroom) return;
    setIsUploadingAudio(true);
    setUploadError(null);

    try {
      const idToken = await teacherUser.getIdToken();
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = String(reader.result || '');
          resolve(result.split(',')[1] || '');
        };
        reader.onerror = () => reject(new Error('Failed to read audio file.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/transcribe-audio', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: file.type || 'audio/mp3',
          teacherLanguage: config.teacherLanguage,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not transcribe audio file.');
      }
      if (data.transcript) {
        await handleBroadcastTextUtterance(data.transcript);
      } else {
        setUploadError('No speech detected in the uploaded audio file.');
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Audio transcription failed.');
    } finally {
      setIsUploadingAudio(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleStudentLanguageChange = (newLanguage: string) => {
    const opt = LANGUAGE_OPTIONS.find((l) => l.label === newLanguage);
    setConfig((prev) => ({
      ...prev,
      studentLanguage: newLanguage,
      studentLanguageCode: opt?.code || 'es',
    }));
    if (connectedRole === 'student') {
      updateStudentPreferences(newLanguage, studentAudioEnabled);
    }
  };

  const handleToggleStudentAudio = () => {
    const next = !studentAudioEnabled;
    setStudentAudioEnabled(next);
    if (connectedRole === 'student') {
      updateStudentPreferences(config.studentLanguage, next);
    }
  };

  const handleLeaveClass = () => {
    disconnect();
    setJoinedClassroom(null);
  };

  const handleCopyJoinLink = (code: string) => {
    const joinUrl = `${window.location.origin}/?code=${code}`;
    void navigator.clipboard.writeText(joinUrl);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  const activeScenario = useMemo(
    () => CLASSROOM_SCENARIOS.find((s) => s.id === activeScenarioId) ?? CLASSROOM_SCENARIOS[0],
    [activeScenarioId]
  );

  const handleSelectScenario = (scenarioId: string) => {
    const scenario = CLASSROOM_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) return;
    setActiveScenarioId(scenario.id);
    setScenarioIndex(0);
    setConfig((prev) => ({
      ...prev,
      teacherLanguage: scenario.teacherLanguage,
      teacherLanguageCode: scenario.teacherLanguageCode,
      teacherBackground: scenario.teacherProfile,
      hostCountry: scenario.hostCountry,
      courseDomain: scenario.courseDomain,
    }));
  };

  const handleStepScenario = () => {
    const line = activeScenario.utterances[scenarioIndex % activeScenario.utterances.length];
    setScenarioIndex((prev) => prev + 1);
    void handleBroadcastTextUtterance(line);
  };

  const handlePlaySpeech = useCallback(
    async (text: string, id: string) => {
      if (!text.trim()) return;
      if (audioPlayerRef.current) {
        audioPlayerRef.current.pause();
        audioPlayerRef.current = null;
      }
      if (playingSpeechId === id) {
        setPlayingSpeechId(null);
        return;
      }
      setPlayingSpeechId(id);

      if (!navigator.onLine && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.onend = () => setPlayingSpeechId(null);
        utterance.onerror = () => setPlayingSpeechId(null);
        window.speechSynthesis.speak(utterance);
        return;
      }

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Speech generation failed.');
        const audio = new Audio(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`);
        audioPlayerRef.current = audio;
        audio.onended = () => setPlayingSpeechId(null);
        audio.onerror = () => setPlayingSpeechId(null);
        await audio.play();
      } catch {
        setPlayingSpeechId(null);
      }
    },
    [playingSpeechId]
  );

  const handleToggleSaveVocab = useCallback(
    (vocab: VocabularyAid, sourceSentence: string) => {
      const norm = vocab.term.trim().toLowerCase();
      setSavedVocab((prev) => {
        const exists = prev.find((v) => v.term.trim().toLowerCase() === norm);
        if (exists) {
          dismissedAutoKeysRef.current.add(`v:${norm}`);
          return prev.filter((v) => v.id !== exists.id);
        }
        dismissedAutoKeysRef.current.delete(`v:${norm}`);
        return [
          {
            ...vocab,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            savedAt: new Date().toISOString(),
            courseDomain: roomMeta?.courseDomain || config.courseDomain,
            sourceSentence,
          },
          ...prev,
        ];
      });
    },
    [config.courseDomain, roomMeta?.courseDomain]
  );

  const handleToggleSaveCultural = useCallback(
    (note: CulturalNote, sourceSentence: string, hostCountryOverride?: string) => {
      const norm = note.title.trim().toLowerCase();
      setSavedCultural((prev) => {
        const exists = prev.find((c) => c.title.trim().toLowerCase() === norm);
        if (exists) {
          dismissedAutoKeysRef.current.add(`c:${norm}`);
          return prev.filter((c) => c.id !== exists.id);
        }
        dismissedAutoKeysRef.current.delete(`c:${norm}`);
        return [
          {
            ...note,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            savedAt: new Date().toISOString(),
            hostCountry: hostCountryOverride || roomMeta?.hostCountry || config.hostCountry,
            sourceSentence,
          },
          ...prev,
        ];
      });
    },
    [config.hostCountry, roomMeta?.hostCountry]
  );

  const handleLoadStarterPack = useCallback(() => {
    const now = new Date().toISOString();
    setSavedVocab((prev) => {
      const existing = new Set(prev.map((v) => v.term.trim().toLowerCase()));
      const additions: SavedVocabCard[] = STARTER_STUDY_VOCAB.filter(
        (v) => !existing.has(v.term.trim().toLowerCase())
      ).map((v, idx) => ({
        ...v,
        id: `starter-v-${Date.now()}-${idx}`,
        savedAt: now,
      }));
      return [...additions, ...prev];
    });
    setSavedCultural((prev) => {
      const existing = new Set(prev.map((c) => c.title.trim().toLowerCase()));
      const additions: SavedCulturalCard[] = STARTER_STUDY_CULTURAL.filter(
        (c) => !existing.has(c.title.trim().toLowerCase())
      ).map((c, idx) => ({
        ...c,
        id: `starter-c-${Date.now()}-${idx}`,
        savedAt: now,
      }));
      return [...additions, ...prev];
    });
  }, []);

  const handleAddCustomCard = useCallback(
    (card: {
      kind: 'vocab' | 'cultural';
      title: string;
      subtitle: string;
      meaning: string;
      tipOrExample: string;
    }) => {
      const now = new Date().toISOString();
      if (card.kind === 'vocab') {
        setSavedVocab((prev) => [
          {
            id: `custom-v-${Date.now()}`,
            savedAt: now,
            term: card.title,
            phonetic: card.subtitle || 'custom note',
            partOfSpeech: 'phrase',
            contextualMeaning: card.meaning,
            nativeEquivalent: card.subtitle || card.meaning,
            exampleInClass: card.tipOrExample || card.meaning,
            courseDomain: roomMeta?.courseDomain || config.courseDomain,
            sourceSentence: card.tipOrExample || 'Added manually to Study Deck',
          },
          ...prev,
        ]);
      } else {
        setSavedCultural((prev) => [
          {
            id: `custom-c-${Date.now()}`,
            savedAt: now,
            title: card.title,
            category: card.subtitle || 'Academic Norm',
            explanation: card.meaning,
            classroomTip: card.tipOrExample || 'Review before seminar or office hours.',
            hostCountry: roomMeta?.hostCountry || config.hostCountry,
            sourceSentence: 'Added manually to Study Deck',
          },
          ...prev,
        ]);
      }
    },
    [config.courseDomain, config.hostCountry, roomMeta?.courseDomain, roomMeta?.hostCountry]
  );

  const handleRemoveVocab = useCallback((id: string) => {
    setSavedVocab((prev) => {
      const target = prev.find((v) => v.id === id);
      if (target) {
        dismissedAutoKeysRef.current.add(`v:${target.term.trim().toLowerCase()}`);
      }
      return prev.filter((v) => v.id !== id);
    });
  }, []);

  const handleRemoveCultural = useCallback((id: string) => {
    setSavedCultural((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) {
        dismissedAutoKeysRef.current.add(`c:${target.title.trim().toLowerCase()}`);
      }
      return prev.filter((c) => c.id !== id);
    });
  }, []);

  const handleClearDeck = useCallback(() => {
    setSavedVocab((prev) => {
      for (const v of prev) dismissedAutoKeysRef.current.add(`v:${v.term.trim().toLowerCase()}`);
      return [];
    });
    setSavedCultural((prev) => {
      for (const c of prev) dismissedAutoKeysRef.current.add(`c:${c.title.trim().toLowerCase()}`);
      return [];
    });
  }, []);

  const selectedSegment = useMemo(
    () => segments.find((s) => s.id === selectedSegmentId) ?? segments[0] ?? null,
    [segments, selectedSegmentId]
  );

  const recentTranscript = useMemo(
    () =>
      segments
        .slice(0, 4)
        .map((s) => s.speakerText)
        .reverse()
        .join(' '),
    [segments]
  );

  const isTeacherBroadcasting =
    connectedRole === 'teacher' && activeClassCode === activeTeacherClassroom?.classCode;

  return (
    <div id="top" className="min-h-screen bg-[#F7F8FA] text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md dark:border-slate-800 dark:bg-[#0B0F17]/95">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Single Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('live');
            }}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            LinguaBridge
          </a>

          {/* Zone 2: Clean Single-Line Nav Links tailored by role */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium">
            {(isTeacher
              ? ([
                  { id: 'live', label: 'Broadcast Studio' },
                  { id: 'atlas', label: 'Cultural Atlas' },
                ] as const)
              : ([
                  { id: 'live', label: 'Live Class' },
                  { id: 'deck', label: 'Study Deck' },
                  { id: 'atlas', label: 'Cultural Atlas' },
                ] as const)
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === item.id
                    ? 'border-blue-700 text-slate-950 dark:border-blue-400 dark:text-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Auth Action (kept subtle for guests so students focus on Join Class) */}
          <div className="flex items-center shrink-0">
            {teacherUser ? (
              <button
                type="button"
                onClick={() => void handleTeacherSignOut()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void handleTeacherSignIn()}
                className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {authLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <LogIn className="h-3.5 w-3.5" />
                )}
                Teacher Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-5 pb-24 sm:px-6 md:pb-12">
        {/* Quiet Utility Strip: Context summary + Install + Theme */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5 dark:border-slate-800">
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {isTeacher
              ? `Instructor Mode · ${teacherUser?.displayName || 'Verified Instructor'}`
              : connectedRole === 'student' && joinedClassroom
              ? `Class ${activeClassCode} · ${roomMeta?.courseDomain || joinedClassroom.courseDomain} · ${config.studentLanguage}`
              : 'Student Classroom Listener · Enter a Class Code to start'}
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>

        {authError && !isTeacher && (
          <p className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
            {authError}
          </p>
        )}

        {activeTab === 'live' && (
          <>
            {/* ============================================================== */}
            {/* GUEST / STUDENT VIEW (Zero teacher controls, ultra-simple HCI) */}
            {/* ============================================================== */}
            {!isTeacher && connectedRole !== 'student' && (
              <section className="mx-auto max-w-xl py-6 md:py-12">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white text-balance">
                    Follow your class in your own language
                  </h1>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                    Enter the 6-character Class Code shared by your teacher to see live captions, vocabulary definitions, cultural context notes, and optional translated audio.
                  </p>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleJoinClassCode();
                    }}
                    className="mt-6 space-y-4"
                  >
                    <label className="block space-y-1.5">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Class Code
                      </span>
                      <input
                        type="text"
                        maxLength={6}
                        value={joinCodeInput}
                        onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                        placeholder="AB3K9M"
                        autoComplete="off"
                        className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-slate-50 px-4 font-mono text-lg font-bold tracking-[0.25em] uppercase text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                      />
                    </label>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block space-y-1.5">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Your Language
                        </span>
                        <select
                          value={config.studentLanguage}
                          onChange={(e) => handleStudentLanguageChange(e.target.value)}
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-slate-50 px-3 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          {LANGUAGE_OPTIONS.filter((l) => l.label !== 'Auto-detect').map((lang) => (
                            <option key={lang.label} value={lang.label}>
                              {lang.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <div className="space-y-1.5">
                        <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Voice Translation
                        </span>
                        <button
                          type="button"
                          onClick={handleToggleStudentAudio}
                          className={`inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                            studentAudioEnabled
                              ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                              : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                          }`}
                        >
                          {studentAudioEnabled ? (
                            <Volume2 className="h-4 w-4" />
                          ) : (
                            <VolumeX className="h-4 w-4" />
                          )}
                          {studentAudioEnabled ? 'Audio On' : 'Captions Only'}
                        </button>
                      </div>
                    </div>

                    {(joinError || sessionError) && (
                      <p className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                        {joinError || sessionError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={joiningRoom || isConnecting}
                      className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-55"
                    >
                      {joiningRoom || isConnecting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Headphones className="h-4 w-4" />
                      )}
                      Join Class
                    </button>
                  </form>
                </div>
              </section>
            )}

            {/* STUDENT CONNECTED CLASSROOM WORKSPACE */}
            {!isTeacher && connectedRole === 'student' && joinedClassroom && (
              <div className="space-y-6">
                {/* Compact Student Session Bar */}
                <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-bold tracking-wider text-slate-900 dark:text-white">
                        {activeClassCode}
                      </span>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      {isRoomLive ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                          Teacher Speaking Live
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                          Waiting for teacher to speak
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {roomMeta?.courseDomain || joinedClassroom.courseDomain} · Teacher:{' '}
                      {roomMeta?.teacherName || joinedClassroom.teacherName} · Host:{' '}
                      {roomMeta?.hostCountry || joinedClassroom.hostCountry}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <select
                      aria-label="Your Language"
                      value={config.studentLanguage}
                      onChange={(e) => handleStudentLanguageChange(e.target.value)}
                      className="min-h-[40px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                    >
                      {LANGUAGE_OPTIONS.filter((l) => l.label !== 'Auto-detect').map((lang) => (
                        <option key={lang.label} value={lang.label}>
                          {lang.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={handleToggleStudentAudio}
                      className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        studentAudioEnabled
                          ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300'
                      }`}
                    >
                      {studentAudioEnabled ? (
                        <Volume2 className="h-3.5 w-3.5" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5" />
                      )}
                      {studentAudioEnabled ? 'Audio On' : 'Muted'}
                    </button>

                    <button
                      type="button"
                      onClick={handleLeaveClass}
                      className="inline-flex min-h-[40px] items-center rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 whitespace-nowrap"
                    >
                      Leave
                    </button>
                  </div>
                </section>

                {/* Two-Column Student Comprehension Workspace */}
                <div className="grid items-start gap-6 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-7">
                    {interimText && (
                      <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30">
                        <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                          Speaking Now
                        </p>
                        <p className="mt-1 text-base leading-relaxed font-medium text-slate-900 dark:text-white">
                          {interimText}
                        </p>
                      </section>
                    )}

                    <section className="space-y-3">
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                          Live Transcript
                        </h2>
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {segments.length} {segments.length === 1 ? 'segment' : 'segments'}
                        </span>
                      </div>

                      {segments.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Connected to Class {activeClassCode}
                          </h3>
                          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            When your teacher begins speaking, live captions, translations, vocabulary definitions, and cultural tips will appear here automatically.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {segments.map((seg) => {
                            const isSelected = selectedSegment?.id === seg.id;
                            return (
                              <article
                                key={seg.id}
                                onClick={() => setSelectedSegmentId(seg.id)}
                                className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
                                  isSelected
                                    ? 'border-blue-600 bg-white shadow-xs dark:border-blue-500 dark:bg-slate-900'
                                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                    {seg.timestamp}
                                    {seg.analysis
                                      ? ` · ${seg.analysis.detectedLanguage} · ${seg.analysis.pragmaticIntent}`
                                      : ''}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handlePlaySpeech(seg.speakerText, `orig-${seg.id}`);
                                    }}
                                    className="inline-flex min-h-[32px] items-center gap-1 rounded-md px-2 text-xs font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                                    aria-label="Replay teacher sentence audio"
                                  >
                                    <Volume2 className="h-3.5 w-3.5" />
                                    {playingSpeechId === `orig-${seg.id}` ? 'Playing' : 'Hear'}
                                  </button>
                                </div>

                                <p className="mt-2 text-[15px] leading-relaxed font-medium text-slate-900 dark:text-slate-100">
                                  {seg.speakerText}
                                </p>

                                {seg.isAnalyzing && (
                                  <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                    Translating into {config.studentLanguage}...
                                  </p>
                                )}

                                {seg.analysis && (
                                  <div className="mt-3 border-t border-slate-100 pt-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
                                    <p className="font-medium text-slate-800 dark:text-slate-200">
                                      {seg.analysis.nativeTranslation}
                                    </p>
                                    <p className="mt-1 text-slate-500 dark:text-slate-400">
                                      {seg.analysis.vocabulary.length} vocabulary terms ·{' '}
                                      {seg.analysis.culturalNotes.length} cultural notes
                                    </p>
                                  </div>
                                )}
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>

                  <div className="lg:col-span-5 lg:sticky lg:top-20">
                    <VocabularyCulturalPanel
                      mode="student"
                      segment={selectedSegment}
                      recentTranscript={recentTranscript}
                      config={{
                        ...config,
                        hostCountry: roomMeta?.hostCountry || config.hostCountry,
                        courseDomain: roomMeta?.courseDomain || config.courseDomain,
                      }}
                      savedVocab={savedVocab}
                      savedCultural={savedCultural}
                      onToggleSaveVocab={handleToggleSaveVocab}
                      onToggleSaveCultural={handleToggleSaveCultural}
                      onPlaySpeech={handlePlaySpeech}
                      playingSpeechId={playingSpeechId}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* ============================================================== */}
            {/* AUTHENTICATED INSTRUCTOR VIEW (Only shown when signed in)      */}
            {/* ============================================================== */}
            {isTeacher && (
              <div className="space-y-6">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="space-y-5">
                    <form
                      onSubmit={handleCreateClassroom}
                      className="grid gap-3 border-b border-slate-100 pb-5 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800"
                    >
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Session Title
                        </span>
                        <input
                          type="text"
                          value={newClassTitle}
                          onChange={(e) => setNewClassTitle(e.target.value)}
                          placeholder="e.g. Week 4 HCI Lecture"
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Spoken Language
                        </span>
                        <select
                          value={config.teacherLanguage}
                          onChange={(e) => {
                            const opt = LANGUAGE_OPTIONS.find((l) => l.label === e.target.value);
                            setConfig((prev) => ({
                              ...prev,
                              teacherLanguage: e.target.value,
                              teacherLanguageCode: opt?.code ?? '',
                            }));
                          }}
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        >
                          {LANGUAGE_OPTIONS.map((lang) => (
                            <option key={lang.label} value={lang.label}>
                              {lang.label}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Host Country
                        </span>
                        <input
                          type="text"
                          value={config.hostCountry}
                          onChange={(e) =>
                            setConfig((prev) => ({ ...prev, hostCountry: e.target.value }))
                          }
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </label>

                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Course Subject
                        </span>
                        <input
                          type="text"
                          value={config.courseDomain}
                          onChange={(e) =>
                            setConfig((prev) => ({ ...prev, courseDomain: e.target.value }))
                          }
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                        />
                      </label>

                      <div className="flex items-end">
                        <button
                          type="submit"
                          disabled={creatingRoom}
                          className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-55 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap"
                        >
                          {creatingRoom ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Plus className="h-3.5 w-3.5" />
                          )}
                          New Class Code
                        </button>
                      </div>
                    </form>

                    {teacherClassrooms.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          Your Rooms:
                        </span>
                        {teacherClassrooms.map((room) => (
                          <button
                            key={room.classCode}
                            type="button"
                            onClick={() => {
                              if (isTeacherBroadcasting) disconnect();
                              setActiveTeacherClassroom(room);
                              setConfig((prev) => ({
                                ...prev,
                                teacherLanguage: room.teacherLanguage,
                                teacherLanguageCode: room.teacherLanguageCode,
                                teacherBackground: room.teacherBackground,
                                hostCountry: room.hostCountry,
                                courseDomain: room.courseDomain,
                              }));
                            }}
                            className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                              activeTeacherClassroom?.classCode === room.classCode
                                ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300'
                            }`}
                          >
                            {room.title} · <span className="font-mono">{room.classCode}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {activeTeacherClassroom && (
                      <div className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-950/60">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              Class Code:
                            </span>
                            <span className="font-mono text-xl font-bold tracking-widest text-slate-900 dark:text-white">
                              {activeTeacherClassroom.classCode}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopyJoinLink(activeTeacherClassroom.classCode)}
                              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              {copiedCode ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              {copiedCode ? 'Join Link Copied' : 'Copy Join Link'}
                            </button>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Users className="h-3.5 w-3.5" />
                              {listenerCount} students listening
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{activeTeacherClassroom.title}</span>
                            {isTeacherBroadcasting && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                                  Broadcasting Mic
                                </span>
                                <div className="h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                                  <div
                                    className="h-full bg-emerald-600 transition-all duration-75"
                                    style={{ width: `${Math.round(micLevel * 100)}%` }}
                                  />
                                </div>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <input
                            ref={fileInputRef}
                            type="file"
                            accept="audio/*"
                            onChange={handleAudioFileUpload}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={isUploadingAudio}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap"
                          >
                            {isUploadingAudio ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Upload className="h-3.5 w-3.5" />
                            )}
                            {isUploadingAudio ? 'Transcribing...' : 'Upload Audio'}
                          </button>

                          <button
                            type="button"
                            disabled={isConnecting}
                            onClick={() => void handleToggleTeacherBroadcast()}
                            className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg px-5 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap ${
                              isTeacherBroadcasting
                                ? 'bg-red-600 hover:bg-red-700'
                                : 'bg-blue-700 hover:bg-blue-800'
                            }`}
                          >
                            {isConnecting ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : isTeacherBroadcasting ? (
                              <MicOff className="h-4 w-4" />
                            ) : (
                              <Mic className="h-4 w-4" />
                            )}
                            {isConnecting
                              ? 'Starting Mic...'
                              : isTeacherBroadcasting
                              ? 'Stop Speaking'
                              : 'Start Speaking'}
                          </button>
                        </div>
                      </div>
                    )}

                    {(authError || sessionError || uploadError) && (
                      <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                        {authError || sessionError || uploadError}
                      </p>
                    )}
                  </div>
                </section>

                <div className="grid items-start gap-6 lg:grid-cols-12">
                  <div className="space-y-5 lg:col-span-7">
                    {activeTeacherClassroom && (
                      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
                        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                          <div>
                            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                              Broadcast Text or Sample Lecture Line
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              {activeScenario.teacherProfile}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={handleStepScenario}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-slate-200 whitespace-nowrap shrink-0"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Broadcast Sample ({(scenarioIndex % activeScenario.utterances.length) + 1}/
                            {activeScenario.utterances.length})
                          </button>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {CLASSROOM_SCENARIOS.map((sc) => (
                            <button
                              key={sc.id}
                              type="button"
                              onClick={() => handleSelectScenario(sc.id)}
                              className={`min-h-[34px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                activeScenarioId === sc.id
                                  ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                                  : 'border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400 dark:hover:text-slate-200'
                              }`}
                            >
                              {sc.hostCountry} · {sc.teacherLanguage}
                            </button>
                          ))}
                        </div>

                        <form
                          onSubmit={handleManualSubmit}
                          className="mt-4 flex gap-2 border-t border-slate-100 pt-4 dark:border-slate-800"
                        >
                          <input
                            type="text"
                            value={manualUtterance}
                            onChange={(e) => setManualUtterance(e.target.value)}
                            placeholder="Type a classroom remark or slide note to broadcast..."
                            className="min-h-[42px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:bg-slate-900"
                          />
                          <button
                            type="submit"
                            disabled={!manualUtterance.trim()}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-45 whitespace-nowrap shrink-0"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Broadcast
                          </button>
                        </form>
                      </section>
                    )}

                    {interimText && (
                      <section className="rounded-2xl border border-blue-200 bg-blue-50/70 p-4 dark:border-blue-900 dark:bg-blue-950/30">
                        <p className="text-xs font-semibold text-blue-800 dark:text-blue-300">
                          Live Broadcast Caption
                        </p>
                        <p className="mt-1 text-base leading-relaxed font-medium text-slate-900 dark:text-white">
                          {interimText}
                        </p>
                      </section>
                    )}

                    <section className="space-y-3">
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                          Broadcast Transcript
                        </h2>
                        <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {segments.length} {segments.length === 1 ? 'segment' : 'segments'}
                        </span>
                      </div>

                      {segments.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Ready to broadcast
                          </h3>
                          <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                            Share your Class Code with students and tap Start Speaking to stream live captions and comprehension aids.
                          </p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {segments.map((seg) => {
                            const isSelected = selectedSegment?.id === seg.id;
                            return (
                              <article
                                key={seg.id}
                                onClick={() => setSelectedSegmentId(seg.id)}
                                className={`cursor-pointer rounded-2xl border p-4 transition-colors ${
                                  isSelected
                                    ? 'border-blue-600 bg-white shadow-xs dark:border-blue-500 dark:bg-slate-900'
                                    : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-slate-700'
                                }`}
                              >
                                <div className="flex items-center justify-between gap-3">
                                  <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                                    {seg.timestamp}
                                    {seg.analysis
                                      ? ` · ${seg.analysis.detectedLanguage} · ${seg.analysis.pragmaticIntent}`
                                      : ''}
                                  </p>
                                </div>
                                <p className="mt-2 text-[15px] leading-relaxed font-medium text-slate-900 dark:text-slate-100">
                                  {seg.speakerText}
                                </p>
                              </article>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </div>

                  <div className="lg:col-span-5 lg:sticky lg:top-20">
                    <VocabularyCulturalPanel
                      mode="teacher"
                      segment={selectedSegment}
                      recentTranscript={recentTranscript}
                      config={config}
                      savedVocab={savedVocab}
                      savedCultural={savedCultural}
                      onToggleSaveVocab={handleToggleSaveVocab}
                      onToggleSaveCultural={handleToggleSaveCultural}
                      onPlaySpeech={handlePlaySpeech}
                      playingSpeechId={playingSpeechId}
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {!isTeacher && activeTab === 'deck' && (
          <StudyDeckView
            savedVocab={savedVocab}
            savedCultural={savedCultural}
            autoSaveDeck={autoSaveDeck}
            onToggleAutoSaveDeck={() => setAutoSaveDeck((prev) => !prev)}
            onLoadStarterPack={handleLoadStarterPack}
            onAddCustomCard={handleAddCustomCard}
            onRemoveVocab={handleRemoveVocab}
            onRemoveCultural={handleRemoveCultural}
            onClearDeck={handleClearDeck}
            onOpenAtlas={() => setActiveTab('atlas')}
            onPlaySpeech={handlePlaySpeech}
            playingSpeechId={playingSpeechId}
          />
        )}

        {activeTab === 'atlas' && (
          <CulturalAtlasView
            isTeacher={isTeacher}
            config={config}
            savedCultural={savedCultural}
            onToggleSaveCultural={handleToggleSaveCultural}
            onPlaySpeech={handlePlaySpeech}
            playingSpeechId={playingSpeechId}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar tailored by role */}
      <nav
        aria-label="Mobile navigation"
        className={`fixed right-0 bottom-0 left-0 z-40 grid h-14 border-t border-slate-200 bg-white/95 backdrop-blur-md md:hidden dark:border-slate-800 dark:bg-[#0B0F17]/95 ${
          isTeacher ? 'grid-cols-2' : 'grid-cols-3'
        }`}
      >
        {(isTeacher
          ? ([
              { id: 'live', label: 'Broadcast', icon: Radio },
              { id: 'atlas', label: 'Cultural Atlas', icon: Compass },
            ] as const)
          : ([
              { id: 'live', label: 'Live Class', icon: Radio },
              { id: 'deck', label: 'Study Deck', icon: BookOpen },
              { id: 'atlas', label: 'Cultural Atlas', icon: Compass },
            ] as const)
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator />
    </div>
  );
}
