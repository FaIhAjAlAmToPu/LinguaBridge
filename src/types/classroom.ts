export type UserRole = 'student' | 'teacher';

export interface ClassroomRecord {
  classCode: string;
  title: string;
  teacherUid: string;
  teacherName: string;
  teacherLanguage: string;
  teacherLanguageCode: string;
  teacherBackground: string;
  hostCountry: string;
  courseDomain: string;
  isActive: boolean;
}

export interface ClassroomConfig {
  teacherLanguage: string;
  teacherLanguageCode: string;
  teacherBackground: string;
  studentLanguage: string;
  studentLanguageCode: string;
  hostCountry: string;
  courseDomain: string;
}

export interface VocabularyAid {
  term: string;
  phonetic: string;
  partOfSpeech: string;
  contextualMeaning: string;
  nativeEquivalent: string;
  exampleInClass: string;
}

export interface CulturalNote {
  title: string;
  category: string;
  explanation: string;
  classroomTip: string;
}

export interface SegmentAnalysis {
  detectedLanguage: string;
  nativeTranslation: string;
  simplifiedClassroomText: string;
  pragmaticIntent: string;
  pragmaticExplanation: string;
  vocabulary: VocabularyAid[];
  culturalNotes: CulturalNote[];
}

export interface TranscriptSegment {
  id: string;
  timestamp: string;
  speakerText: string;
  analysis?: SegmentAnalysis;
  isAnalyzing?: boolean;
  error?: string;
}

export interface SavedVocabCard extends VocabularyAid {
  id: string;
  savedAt: string;
  courseDomain: string;
  sourceSentence: string;
}

export interface SavedCulturalCard extends CulturalNote {
  id: string;
  savedAt: string;
  hostCountry: string;
  sourceSentence: string;
}

export interface ClassroomScenario {
  id: string;
  title: string;
  hostCountry: string;
  teacherProfile: string;
  courseDomain: string;
  studentLanguage: string;
  studentLanguageCode: string;
  teacherLanguage: string;
  teacherLanguageCode: string;
  utterances: string[];
}
