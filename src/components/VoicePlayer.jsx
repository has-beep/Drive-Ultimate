import React, { useState, useEffect, useRef } from "react";
import { Play, Pause } from "lucide-react";

export default function VoicePlayer({ audioUrl, duration }) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0); // 0 to 100
  const audioRef = useRef(null);
  const animationRef = useRef(null);

  useEffect(() => {
    audioRef.current = new Audio(audioUrl);
    
    const handleEnded = () => {
      setIsPlaying(false);
      setProgress(0);
      cancelAnimationFrame(animationRef.current);
    };

    const handleGlobalPlay = (e) => {
      if (e.detail && e.detail.audioUrl !== audioUrl) {
        setIsPlaying(false);
      }
    };

    audioRef.current.addEventListener("ended", handleEnded);
    window.addEventListener("family_voice_play", handleGlobalPlay);

    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeEventListener("ended", handleEnded);
      }
      window.removeEventListener("family_voice_play", handleGlobalPlay);
      cancelAnimationFrame(animationRef.current);
    };
  }, [audioUrl]);

  const updateProgress = () => {
    if (audioRef.current) {
      const current = audioRef.current.currentTime;
      const total = audioRef.current.duration || duration || 1;
      setProgress((current / total) * 100);
      if (isPlaying) {
        animationRef.current = requestAnimationFrame(updateProgress);
      }
    }
  };

  useEffect(() => {
    if (isPlaying) {
      // Announce to other players that we are starting playback
      window.dispatchEvent(new CustomEvent("family_voice_play", { detail: { audioUrl } }));
      
      audioRef.current.play().catch((err) => {
        console.error("Audio playback error:", err);
        setIsPlaying(false);
      });
      animationRef.current = requestAnimationFrame(updateProgress);
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      cancelAnimationFrame(animationRef.current);
    }
  }, [isPlaying]);

  const togglePlay = () => {
    setIsPlaying(!isPlaying);
  };

  // Generate some random bar heights for simulated waveform
  const barHeights = [40, 60, 25, 75, 45, 90, 30, 80, 50, 65, 35, 70, 40, 55, 30];

  return (
    <div className="voice-comment-player">
      <button className="play-pause-btn" onClick={togglePlay} aria-label={isPlaying ? "Pause" : "Play"}>
        {isPlaying ? <Pause size={14} fill="white" /> : <Play size={14} fill="white" style={{ marginLeft: "2px" }} />}
      </button>

      <div className={`waveform-sim ${isPlaying ? "playing" : ""}`}>
        {barHeights.map((height, idx) => {
          const isActive = progress > (idx / barHeights.length) * 100;
          return (
            <div
              key={idx}
              className={`waveform-bar ${isActive ? "active" : ""}`}
              style={{
                height: `${height}%`,
                opacity: isActive ? 1 : 0.4
              }}
            />
          );
        })}
      </div>

      <span className="voice-duration">
        {duration ? `${Math.round(duration)}s` : "voice"}
      </span>
    </div>
  );
}
