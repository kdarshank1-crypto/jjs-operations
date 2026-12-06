"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, Trash2, Volume2 } from "lucide-react";
import { voiceNoteMaxBytes, voiceNoteMaxSeconds, voiceNoteTypes, type VoiceInput, type VoiceNote } from "@/lib/model";
import { Button } from "./ui/button";

export function VoiceRecorder({ value, onChange, onRecordingChange, disabled }: {
  value?: VoiceInput; onChange: (value?: VoiceInput) => void; onRecordingChange: (active: boolean) => void; disabled?: boolean;
}) {
  const [state, setState] = useState<"idle" | "starting" | "recording" | "saving">("idle");
  const [error, setError] = useState("");
  const [canStop, setCanStop] = useState(false);
  const mic = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const startTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
      clearTimeout(startTimer.current);
      if (recorder.current?.state === "recording") recorder.current.stop();
      mic.current?.getTracks().forEach(track => track.stop());
    };
  }, []);

  function releaseMic() {
    clearTimeout(timer.current);
    clearTimeout(startTimer.current);
    mic.current?.getTracks().forEach(track => track.stop());
    mic.current = null;
  }
  function finish(message = "") {
    releaseMic();
    if (!mounted.current) return;
    setError(message);
    setState("idle");
    onRecordingChange(false);
  }
  async function start() {
    setError("");
    setCanStop(false);
    setState("starting");
    onRecordingChange(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        finish("This browser cannot record a voice note. You can still write the complaint.");
        return;
      }
      const mime = voiceNoteTypes.find(type => MediaRecorder.isTypeSupported(type));
      if (!mime) {
        finish("This browser does not support the voice note formats.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (!mounted.current) { stream.getTracks().forEach(track => track.stop()); return; }
      mic.current = stream;
      const capture = new MediaRecorder(stream, { mimeType: mime, audioBitsPerSecond: 48_000 });
      recorder.current = capture;
      const chunks: Blob[] = [];
      let size = 0;
      capture.ondataavailable = event => {
        if (!event.data.size) return;
        size += event.data.size;
        if (size <= voiceNoteMaxBytes) chunks.push(event.data);
        else if (capture.state === "recording") capture.stop();
      };
      capture.onerror = () => {
        capture.onstop = null;
        finish("Recording failed. Try again.");
      };
      capture.onstop = () => {
        releaseMic();
        if (!mounted.current) return;
        if (!size) { finish("No audio was captured. Try recording again."); return; }
        if (size > voiceNoteMaxBytes) { finish("Record a shorter voice note and try again."); return; }
        setState("saving");
        const reader = new FileReader();
        reader.onload = () => {
          if (!mounted.current) return;
          const data = String(reader.result).split(",")[1];
          onChange({ mime, data });
          finish();
        };
        reader.onerror = () => finish("The recording could not be saved. Try again.");
        reader.readAsDataURL(new Blob(chunks, { type: mime }));
      };
      capture.start(250);
      setState("recording");
      startTimer.current = setTimeout(() => setCanStop(true), 500);
      timer.current = setTimeout(() => { if (capture.state === "recording") capture.stop(); }, voiceNoteMaxSeconds * 1000);
    } catch (cause) {
      finish(cause instanceof DOMException && cause.name === "NotAllowedError" ? "Allow microphone access to record a voice note." : "The microphone could not be started.");
    }
  }
  return <div className="voice-recorder stack">
    {value ? <>
      <audio controls preload="none" aria-label="Preview voice note" src={`data:${value.mime};base64,${value.data}`}/>
      <Button variant="outline" disabled={disabled} onClick={() => onChange(undefined)}><Trash2 size={17} aria-hidden="true"/> Remove recording</Button>
    </> : state === "recording" ? <Button variant="danger" disabled={!canStop} onClick={() => { if (recorder.current?.state === "recording") recorder.current.stop(); }}><Square size={17} aria-hidden="true"/> Stop recording</Button>
      : <Button variant="outline" disabled={disabled || state !== "idle"} onClick={start}><Mic size={18} aria-hidden="true"/>
        {state === "starting" ? "Opening microphone…" : state === "saving" ? "Preparing recording…" : "Record voice note"}
      </Button>}
    <small className="muted">{state === "recording" ? "Recording · " : ""}Up to {voiceNoteMaxSeconds} seconds. Saved recordings are deleted after 30 days.</small>
    {error && <p className="error" role="alert">{error}</p>}
  </div>;
}

export function VoiceNotes({ notes, now }: { notes: VoiceNote[]; now: string }) {
  const [wallTime, setWallTime] = useState(0);
  const effective = Math.max(Date.parse(now), wallTime);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    function check() {
      clearTimeout(timer);
      const clock = Date.now();
      setWallTime(clock);
      const next = Math.min(...notes.map(note => Date.parse(note.expires)).filter(expiry => expiry > Math.max(Date.parse(now), clock)));
      if (Number.isFinite(next)) timer = setTimeout(check, Math.min(next - clock, 2_147_483_647));
    }
    timer = setTimeout(check, 0);
    return () => clearTimeout(timer);
  }, [notes, now]);
  return <div className="voice-notes stack">
    {notes.map(note => {
      const label = note.source === "client" ? "Client voice note" : "Staff voice note";
      return <div className="voice-note" key={note.id}>
        <strong><Volume2 size={20} aria-hidden="true"/>{label}</strong>
        {Date.parse(note.expires) <= effective ? <p className="muted">Voice note removed after 30 days.</p>
          : <audio
            aria-label={label}
            controls
            preload="none"
            src={note.data ? `data:${note.mime};base64,${note.data}` : "/api/operations/voice/" + note.id}
          />}
      </div>;
    })}
  </div>;
}
