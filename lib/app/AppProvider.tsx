'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PRESENT_WORDS_PER_SLIDE } from '@/lib/narration/timing';
import type { QaSlide } from '@/lib/qa/context';
import { DEFAULT_LAYOUT, type PresenterLayout } from '@/lib/stage/layout';
import { buildPlaylist, type PresentStyle } from '@/lib/stage/playlist';
import { useIngest } from './useIngest';
import { useNarration } from './useNarration';
import { usePresentation } from './usePresentation';

interface Health { set: Record<string, boolean> }

function useAppState() {
  const ingest = useIngest();
  const narr = useNarration(ingest.slides, ingest.images);

  const [layout, setLayout] = useState<PresenterLayout>(DEFAULT_LAYOUT);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  /** circle: the glowing orb. hidden: no presenter on screen. photo: the user's own picture in the circle. */
  const [presenterMode, setPresenterMode] = useState<'circle' | 'hidden' | 'photo'>('circle');
  const [style, setStyle] = useState<PresentStyle>('improvise');
  const [saveVideo, setSaveVideo] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [health, setHealth] = useState<Health | null>(null);
  const [pendingWrite, setPendingWrite] = useState(false);

  useEffect(() => { fetch('/api/health').then((r) => r.json()).then(setHealth).catch(() => {}); }, []);
  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  const { slides, slideUrls } = ingest;

  const playlist = useMemo(
    () => buildPlaylist(
      slides.map((s, i) => ({
        position: i, title: s.title, paragraphs: s.paragraphs, notes: s.notes,
        narration: narr.lines[s.index]?.text ?? '', skipped: !!narr.lines[s.index]?.skip,
      })),
      style,
      PRESENT_WORDS_PER_SLIDE,
    ),
    [slides, narr.lines, style],
  );

  // A video-only run presents the same way as a live one (improvising from the script and the slide's own
  // text by default). "Read it exactly" reads the script word for word, when there is one.
  const videoStyle: PresentStyle = style === 'script' && narr.hasAny ? 'script' : 'improvise';
  const videoPlaylist = useMemo(
    () => buildPlaylist(
      slides.map((s, i) => ({
        position: i, title: s.title, paragraphs: s.paragraphs, notes: s.notes,
        narration: narr.lines[s.index]?.text ?? '', skipped: !!narr.lines[s.index]?.skip,
      })),
      videoStyle,
      PRESENT_WORDS_PER_SLIDE,
    ),
    [slides, narr.lines, videoStyle],
  );
  // About how long a video takes to make: it is made in real time, so this is about its length.
  const videoSeconds = Math.round(videoPlaylist.reduce((t, i) => t + (i.expectedSeconds ?? 0) + 2, 0) + 15);

  // What the presenter is told about the deck when its session starts, so it can answer questions.
  const qaContext = useMemo<QaSlide[]>(
    () => slides.map((s, i) => ({ title: s.title, text: s.paragraphs, narration: narr.narrations[i] ?? '' })),
    [slides, narr.narrations],
  );

  // What is actually drawn: the mode decides the shape and whether the uploaded picture is used.
  const shownLayout = useMemo<PresenterLayout>(() => ({ ...layout, shape: presenterMode === 'hidden' ? 'hidden' : 'circle' }), [layout, presenterMode]);
  const shownPhoto = presenterMode === 'photo' ? photoUrl : null;

  const present = usePresentation({
    playlist, videoPlaylist, videoStyle, qaContext, slideUrls, photoUrl: shownPhoto, layout: shownLayout, style, saveVideo, micOn,
    slideTitles: slides.map((s) => s.title ?? `Slide ${s.index}`),
  });

  // After a deck loads, draft the script (once, and only if the user agreed to send slide text to Gemini).
  // Once per deck: React may run this effect twice in development, which would ask Gemini twice.
  const wroteFor = useRef<unknown>(null);
  useEffect(() => {
    if (!pendingWrite || slides.length === 0 || ingest.busy) return;
    if (wroteFor.current === slides) return;
    wroteFor.current = slides;
    setPendingWrite(false);
    void narr.write();
  }, [pendingWrite, slides, ingest.busy, narr]);

  const openDeck = useCallback(async (files: File[]) => {
    const ok = await ingest.load(files);
    if (ok) setPendingWrite(true);
    return ok;
  }, [ingest]);

  const openSample = useCallback(async (name?: string) => {
    const ok = await ingest.loadSample(name);
    if (ok) setPendingWrite(true);
    return ok;
  }, [ingest]);

  const setPhoto = useCallback((file: File | null) => {
    setPhotoUrl((old) => { if (old) URL.revokeObjectURL(old); return file ? URL.createObjectURL(file) : null; });
  }, []);

  const reset = useCallback(async () => {
    await present.endSession();
    present.clearVideo();
    ingest.reset();
    setPendingWrite(false);
  }, [present, ingest]);

  const missing = health ? ['AGORA_APP_ID', 'AGORA_APP_CERTIFICATE'].filter((n) => !health.set[n]) : [];
  const preparing = ingest.busy ?? (narr.busy ? 'Writing the script…' : pendingWrite ? 'Preparing…' : null);
  let blockedReason: string | null = null;
  if (missing.length) blockedReason = `Missing Agora setting: ${missing.join(', ')}.`;
  else if (playlist.length === 0) blockedReason = 'There is nothing to present. Edit the script or add text to the slides.';

  return {
    ...ingest, narr, present, layout: shownLayout, setLayout, photoUrl: shownPhoto, hasPhoto: Boolean(photoUrl), setPhoto,
    presenterMode, setPresenterMode, style, setStyle,
    saveVideo, setSaveVideo, micOn, setMicOn, playlist, videoSeconds, preparing, blockedReason, openDeck, openSample, reset,
    ready: ingest.slides.length > 0 && !preparing,
  };
}

type AppApi = ReturnType<typeof useAppState>;
const Ctx = createContext<AppApi | null>(null);

/** One deck, one script and one live session shared by every page. It lives in memory; a reload starts over. */
export function AppProvider({ children }: { children: ReactNode }) {
  const state = useAppState();
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useApp(): AppApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}
