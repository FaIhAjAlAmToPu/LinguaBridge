import { useCallback, useEffect, useRef, useState } from 'react';
import { ClassroomRecord, SegmentAnalysis, TranscriptSegment } from '../types/classroom';

function floatTo16BitPCMBase64(float32Array: Float32Array): string {
  const buffer = new ArrayBuffer(float32Array.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < float32Array.length; i++) {
    const s = Math.max(-1, Math.min(1, float32Array[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function useClassroomSession() {
  const [connectedRole, setConnectedRole] = useState<'teacher' | 'student' | null>(null);
  const [activeClassCode, setActiveClassCode] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isRoomLive, setIsRoomLive] = useState(false);
  const [listenerCount, setListenerCount] = useState(0);
  const [roomMeta, setRoomMeta] = useState<{
    teacherName: string;
    courseDomain: string;
    hostCountry: string;
    teacherLanguage: string;
  } | null>(null);

  const [interimText, setInterimText] = useState('');
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [selectedSegmentId, setSelectedSegmentId] = useState<string | null>(null);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const audioQueueRef = useRef<string[]>([]);
  const isPlayingQueueRef = useRef(false);
  const currentAudioElRef = useRef<HTMLAudioElement | null>(null);
  const audioEnabledRef = useRef(false);

  const playNextAudio = useCallback(() => {
    if (!audioEnabledRef.current) {
      audioQueueRef.current = [];
      isPlayingQueueRef.current = false;
      return;
    }
    if (isPlayingQueueRef.current) return;
    const next = audioQueueRef.current.shift();
    if (!next) return;

    isPlayingQueueRef.current = true;
    const audio = new Audio(next);
    currentAudioElRef.current = audio;
    const finish = () => {
      isPlayingQueueRef.current = false;
      currentAudioElRef.current = null;
      playNextAudio();
    };
    audio.onended = finish;
    audio.onerror = finish;
    audio.play().catch(finish);
  }, []);

  const stopAudioQueue = useCallback(() => {
    audioQueueRef.current = [];
    isPlayingQueueRef.current = false;
    if (currentAudioElRef.current) {
      currentAudioElRef.current.pause();
      currentAudioElRef.current = null;
    }
  }, []);

  const disconnect = useCallback(() => {
    stopAudioQueue();
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (inputAudioCtxRef.current) {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setConnectedRole(null);
    setActiveClassCode(null);
    setIsConnecting(false);
    setIsRoomLive(false);
    setMicLevel(0);
    setInterimText('');
  }, [stopAudioQueue]);

  const handleServerMessage = useCallback(
    (rawData: string) => {
      try {
        const msg = JSON.parse(rawData);
        if (msg.type === 'ready') {
          setIsConnecting(false);
          setConnectedRole(msg.role);
          setActiveClassCode(msg.classCode);
          setIsRoomLive(msg.role === 'teacher' ? true : Boolean(msg.isLive));
          setListenerCount(Number(msg.listenerCount || 0));
          if (msg.teacherName || msg.courseDomain) {
            setRoomMeta({
              teacherName: msg.teacherName || 'Instructor',
              courseDomain: msg.courseDomain || 'Classroom Session',
              hostCountry: msg.hostCountry || 'United States',
              teacherLanguage: msg.teacherLanguage || 'Auto-detect',
            });
          }
          if (Array.isArray(msg.segments)) {
            const hydrated: TranscriptSegment[] = msg.segments.map(
              (s: { id: string; timestamp: string; speakerText: string; analysis?: SegmentAnalysis }) => ({
                id: s.id,
                timestamp: s.timestamp,
                speakerText: s.speakerText,
                analysis: s.analysis,
                isAnalyzing: false,
              })
            );
            setSegments(hydrated);
            if (hydrated[0]) {
              setSelectedSegmentId(hydrated[0].id);
            }
          }
        } else if (msg.type === 'presence') {
          setListenerCount(Number(msg.listenerCount || 0));
          setIsRoomLive(Boolean(msg.isLive));
          if (msg.teacherName || msg.courseDomain) {
            setRoomMeta({
              teacherName: msg.teacherName || 'Instructor',
              courseDomain: msg.courseDomain || 'Classroom Session',
              hostCountry: msg.hostCountry || 'United States',
              teacherLanguage: msg.teacherLanguage || 'Auto-detect',
            });
          }
        } else if (msg.type === 'interimTranscript') {
          setInterimText(msg.text || '');
        } else if (msg.type === 'finalSegment' && msg.segment) {
          setInterimText('');
          const seg: TranscriptSegment = {
            id: msg.segment.id,
            timestamp: msg.segment.timestamp,
            speakerText: msg.segment.speakerText,
            isAnalyzing: true,
          };
          setSegments((prev) => {
            if (prev.some((p) => p.id === seg.id)) return prev;
            return [seg, ...prev];
          });
          setSelectedSegmentId(seg.id);
        } else if (msg.type === 'segmentAnalysis') {
          setSegments((prev) =>
            prev.map((s) =>
              s.id === msg.segmentId
                ? { ...s, isAnalyzing: false, analysis: msg.analysis as SegmentAnalysis }
                : s
            )
          );
        } else if (msg.type === 'segmentError') {
          setSegments((prev) =>
            prev.map((s) =>
              s.id === msg.segmentId ? { ...s, isAnalyzing: false, error: msg.message } : s
            )
          );
        } else if (msg.type === 'translatedAudio' && msg.audioBase64) {
          if (audioEnabledRef.current) {
            audioQueueRef.current.push(
              `data:${msg.mimeType || 'audio/wav'};base64,${msg.audioBase64}`
            );
            playNextAudio();
          }
        } else if (msg.type === 'error') {
          setSessionError(msg.message || 'Classroom connection error.');
          setIsConnecting(false);
        }
      } catch {
        // Ignore malformed server payload
      }
    },
    [playNextAudio]
  );

  const startTeacherBroadcast = useCallback(
    async (params: {
      classroom: ClassroomRecord;
      idToken: string;
      previewLang: string;
    }) => {
      disconnect();
      setSessionError(null);
      setIsConnecting(true);

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const qs = new URLSearchParams({
          role: 'teacher',
          code: params.classroom.classCode,
          token: params.idToken,
          teacherName: params.classroom.teacherName,
          teacherLanguage: params.classroom.teacherLanguage,
          sourceLang: params.classroom.teacherLanguageCode,
          teacherBackground: params.classroom.teacherBackground,
          hostCountry: params.classroom.hostCountry,
          courseDomain: params.classroom.courseDomain,
          previewLang: params.previewLang,
        });

        const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${qs.toString()}`);
        wsRef.current = ws;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        inputAudioCtxRef.current = inputCtx;
        const source = inputCtx.createMediaStreamSource(stream);
        const processor = inputCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        ws.onopen = () => {
          source.connect(processor);
          processor.connect(inputCtx.destination);
        };

        processor.onaudioprocess = (event) => {
          const channel = event.inputBuffer.getChannelData(0);
          let sum = 0;
          for (let i = 0; i < channel.length; i++) {
            sum += channel[i] * channel[i];
          }
          setMicLevel(Math.min(1, Math.sqrt(sum / channel.length) * 6));

          if (wsRef.current?.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ audio: floatTo16BitPCMBase64(channel) }));
          }
        };

        ws.onmessage = (e) => handleServerMessage(e.data);
        ws.onerror = () => {
          setSessionError('Could not connect teacher broadcast WebSocket.');
          disconnect();
        };
        ws.onclose = () => {
          setIsConnecting(false);
          setIsRoomLive(false);
        };
      } catch (err) {
        setSessionError(
          err instanceof Error
            ? err.message
            : 'Microphone access was denied on the teacher device.'
        );
        disconnect();
      }
    },
    [disconnect, handleServerMessage]
  );

  const joinAsStudent = useCallback(
    (params: {
      classroom: ClassroomRecord;
      studentLanguage: string;
      audioEnabled: boolean;
    }) => {
      disconnect();
      setSessionError(null);
      setIsConnecting(true);
      audioEnabledRef.current = params.audioEnabled;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const qs = new URLSearchParams({
        role: 'student',
        code: params.classroom.classCode,
        studentLanguage: params.studentLanguage,
        audioEnabled: String(params.audioEnabled),
        teacherName: params.classroom.teacherName,
        courseDomain: params.classroom.courseDomain,
        hostCountry: params.classroom.hostCountry,
        teacherLanguage: params.classroom.teacherLanguage,
      });

      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/live?${qs.toString()}`);
      wsRef.current = ws;

      ws.onmessage = (e) => handleServerMessage(e.data);
      ws.onerror = () => {
        setSessionError('Could not connect to classroom session.');
        disconnect();
      };
      ws.onclose = () => {
        setIsConnecting(false);
      };
    },
    [disconnect, handleServerMessage]
  );

  const updateStudentPreferences = useCallback(
    (studentLanguage: string, audioEnabled: boolean) => {
      audioEnabledRef.current = audioEnabled;
      if (!audioEnabled) {
        stopAudioQueue();
      }
      if (wsRef.current?.readyState === WebSocket.OPEN && connectedRole === 'student') {
        wsRef.current.send(
          JSON.stringify({
            type: 'updatePreferences',
            studentLanguage,
            audioEnabled,
          })
        );
      }
    },
    [connectedRole, stopAudioQueue]
  );

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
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
  };
}
