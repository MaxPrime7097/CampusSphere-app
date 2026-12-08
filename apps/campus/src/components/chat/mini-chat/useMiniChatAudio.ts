import { useEffect, useRef, useState } from "react";

interface UseMiniChatAudioOptions {
  onSendAudio: (file: File, duration: number) => void | Promise<void>;
  onPermissionError: () => void;
}

export function useMiniChatAudio({ onSendAudio, onPermissionError }: UseMiniChatAudioOptions) {
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const onSendAudioRef = useRef(onSendAudio);
  onSendAudioRef.current = onSendAudio;

  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // Clean audio stream & timer on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];

      const preferredMime =
        typeof MediaRecorder !== "undefined" && typeof MediaRecorder.isTypeSupported === "function"
          ? MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
            ? "audio/webm;codecs=opus"
            : MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")
            ? "audio/ogg;codecs=opus"
            : MediaRecorder.isTypeSupported("audio/mp4")
            ? "audio/mp4"
            : ""
          : "";
      const mediaRecorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = () => {
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }
      };

      mediaRecorder.start(100);
      setIsRecording(true);
      setRecordSeconds(0);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((sec) => sec + 1);
      }, 1000);
    } catch {
      onPermissionError();
    }
  };

  const cancelRecording = () => {
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    audioChunksRef.current = [];
    setIsRecording(false);
    setRecordSeconds(0);
  };

  const stopAndSendRecording = () => {
    if (!mediaRecorderRef.current || mediaRecorderRef.current.state === "inactive") return;
    if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);

    const recordedDuration = Math.max(1, recordSeconds);
    mediaRecorderRef.current.onstop = () => {
      const rawMime = mediaRecorderRef.current?.mimeType || "audio/webm";
      const cleanMime = rawMime.split(";")[0].trim().toLowerCase() || "audio/webm";
      const ext = cleanMime.includes("mp4") || cleanMime.includes("m4a")
        ? "m4a"
        : cleanMime.includes("ogg")
        ? "ogg"
        : "webm";
      const blob = new Blob(audioChunksRef.current, { type: cleanMime });
      const audioFile = new File([blob], `vocal-${Date.now()}.${ext}`, {
        type: cleanMime,
      });

      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      setIsRecording(false);
      setRecordSeconds(0);

      void onSendAudioRef.current(audioFile, recordedDuration);
    };

    mediaRecorderRef.current.stop();
  };

  return {
    isRecording,
    recordSeconds,
    startRecording,
    cancelRecording,
    stopAndSendRecording,
  };
}
