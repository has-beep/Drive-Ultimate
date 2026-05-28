import React, { useState, useRef, useEffect } from "react";
import { Mic, Square, Loader } from "lucide-react";

export default function VoiceRecorder({ onRecordingComplete }) {
  const [isRecording, setIsRecording] = useState(false);
  const [loading, setLoading] = useState(false);
  const [duration, setDuration] = useState(0);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunksRef.current = [];
      
      const options = { mimeType: "audio/webm" };
      // Fallback if webm is not supported (e.g. iOS Safari)
      let mediaRecorder;
      try {
        mediaRecorder = new MediaRecorder(stream, options);
      } catch (e) {
        mediaRecorder = new MediaRecorder(stream);
      }

      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        setLoading(true);
        const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || "audio/webm" });
        
        // Stop all audio tracks to release microphone
        stream.getTracks().forEach((track) => track.stop());

        if (onRecordingComplete) {
          await onRecordingComplete(audioBlob, duration);
        }
        setLoading(false);
        setDuration(0);
      };

      mediaRecorder.start();
      setIsRecording(true);
      setDuration(0);

      // Start timer
      timerRef.current = setInterval(() => {
        setDuration((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      console.error("Microphone permission blocked or not available:", err);
      alert("Microphone access is required to record voice notes.");
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    }
  };

  if (loading) {
    return (
      <button className="circle-btn mic-btn" disabled>
        <Loader size={18} className="animate-spin" style={{ color: "var(--primary)" }} />
      </button>
    );
  }

  return (
    <button
      type="button"
      className={`circle-btn mic-btn ${isRecording ? "recording" : ""}`}
      onClick={isRecording ? stopRecording : startRecording}
      title={isRecording ? `Stop recording (${duration}s)` : "Record voice note"}
    >
      {isRecording ? <Square size={16} fill="white" /> : <Mic size={18} />}
    </button>
  );
}
