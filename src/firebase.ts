import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  User,
  getAuth,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { ClassroomRecord } from './types/classroom';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInTeacherWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await syncTeacherProfile(result.user);
  return result.user;
}

export async function signOutTeacher(): Promise<void> {
  await signOut(auth);
}

export async function syncTeacherProfile(user: User): Promise<void> {
  const path = `teachers/${user.uid}`;
  try {
    await setDoc(doc(db, 'teachers', user.uid), {
      uid: user.uid,
      displayName: (user.displayName || 'Instructor').slice(0, 100),
      email: (user.email || '').slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function generateClassCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const values = new Uint32Array(6);
  crypto.getRandomValues(values);
  for (let i = 0; i < 6; i++) {
    code += alphabet[values[i] % alphabet.length];
  }
  return code;
}

export interface CreateClassroomInput {
  title: string;
  teacherLanguage: string;
  teacherLanguageCode: string;
  teacherBackground: string;
  hostCountry: string;
  courseDomain: string;
}

export async function createClassroomSession(
  user: User,
  input: CreateClassroomInput
): Promise<ClassroomRecord> {
  const classCode = generateClassCode();
  const path = `classrooms/${classCode}`;
  const teacherName = (user.displayName || 'Instructor').trim().slice(0, 100);

  const payload = {
    classCode,
    title: input.title.trim().slice(0, 120) || `${input.courseDomain.trim()} Session`,
    teacherUid: user.uid,
    teacherName,
    teacherLanguage: input.teacherLanguage.trim().slice(0, 60) || 'Auto-detect',
    teacherLanguageCode: input.teacherLanguageCode.trim().slice(0, 20),
    teacherBackground: input.teacherBackground.trim().slice(0, 160),
    hostCountry: input.hostCountry.trim().slice(0, 80) || 'United States',
    courseDomain: input.courseDomain.trim().slice(0, 120) || 'General Lecture',
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'classrooms', classCode), payload);
    return {
      classCode: payload.classCode,
      title: payload.title,
      teacherUid: payload.teacherUid,
      teacherName: payload.teacherName,
      teacherLanguage: payload.teacherLanguage,
      teacherLanguageCode: payload.teacherLanguageCode,
      teacherBackground: payload.teacherBackground,
      hostCountry: payload.hostCountry,
      courseDomain: payload.courseDomain,
      isActive: true,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateClassroomSession(
  classCode: string,
  updates: Partial<
    Pick<
      ClassroomRecord,
      | 'title'
      | 'teacherName'
      | 'teacherLanguage'
      | 'teacherLanguageCode'
      | 'teacherBackground'
      | 'hostCountry'
      | 'courseDomain'
      | 'isActive'
    >
  >
): Promise<void> {
  const cleanCode = classCode.trim().toUpperCase();
  const path = `classrooms/${cleanCode}`;
  try {
    await updateDoc(doc(db, 'classrooms', cleanCode), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listTeacherClassrooms(teacherUid: string): Promise<ClassroomRecord[]> {
  const path = 'classrooms';
  try {
    const q = query(
      collection(db, path),
      where('teacherUid', '==', teacherUid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        classCode: String(data.classCode || d.id),
        title: String(data.title || 'Classroom Session'),
        teacherUid: String(data.teacherUid || ''),
        teacherName: String(data.teacherName || 'Instructor'),
        teacherLanguage: String(data.teacherLanguage || 'Auto-detect'),
        teacherLanguageCode: String(data.teacherLanguageCode || ''),
        teacherBackground: String(data.teacherBackground || ''),
        hostCountry: String(data.hostCountry || 'United States'),
        courseDomain: String(data.courseDomain || 'General Lecture'),
        isActive: Boolean(data.isActive),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getClassroomByCode(rawCode: string): Promise<ClassroomRecord | null> {
  const cleanCode = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(cleanCode)) {
    return null;
  }
  const path = `classrooms/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'classrooms', cleanCode));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      classCode: String(data.classCode || snap.id),
      title: String(data.title || 'Classroom Session'),
      teacherUid: String(data.teacherUid || ''),
      teacherName: String(data.teacherName || 'Instructor'),
      teacherLanguage: String(data.teacherLanguage || 'Auto-detect'),
      teacherLanguageCode: String(data.teacherLanguageCode || ''),
      teacherBackground: String(data.teacherBackground || ''),
      hostCountry: String(data.hostCountry || 'United States'),
      courseDomain: String(data.courseDomain || 'General Lecture'),
      isActive: Boolean(data.isActive),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}
