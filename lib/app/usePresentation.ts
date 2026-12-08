'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayItem, SlideTiming } from '@/lib/stage/driver';
import { SlideDriver } from '@/lib/stage/driver';
import { toCues, toSrt, toVtt } from '@/lib/stage/captions';
import type { PresenterLayout } from '@/lib/stage/layout';
import type { PresentStyle } from '@/lib/stage/playlist';
import { spokenFromSlides } from '@/lib/stage/transcriptCaptions';
import { useStageRecording } from '@/lib/stage/useStageRecording';
import { useStageSession } from '@/lib/stage/useStageSession';
import type { QaSlide } from '@/lib/qa/context';

export type Phase = 'idle' | 'connecting' | 'live' | 'finished' | 'error';
/** live: the audience can talk to the presenter. video: no interaction, just make the video. */
export type RunMode = 'live' | 'video';

export interface RunSettings {
  playlist: PlayItem[];
  /** What a video-only run says: the script exactly when there is one. */
  videoPlaylist: PlayItem[];
  videoStyle: PresentStyle;
  qaContext: QaSlide[];
  slideUrls: string[] | null;
  photoUrl: string | null;
  layout: PresenterLayout;
  slideTitles: string[];
  style: PresentStyle;
  saveVideo: boolean;
  micOn: boolean;
}

export interface CaptionFiles { vttUrl: string; srtUrl: string }

/**
 * Runs the live presentation: connects the presenter, opens the microphone so the audience can break in,
 * records the stage, and walks through the slides, resuming after any conversation. One click starts all of it.
 */
export function usePresentation(settings: RunSettings) {
  const session = useStageSession();
  const rec = useStageRecording();
  const [phase, setPhase] = useState<Phase>('idle');
  const [pos, setPos] = useState(0);
  const [runError, setRunError] = useState<string | null>(null);
  const [timings, setTimings] = useState<SlideTiming[] | null>(null);
  const [captionFiles, setCaptionFiles] = useState<CaptionFiles | null>(null);
  const [mode, setMode] = useState<RunMode>('live');
  const [startedAt, setStartedAt] = useState<number | null>(null);

  // Everything the run reads is kept in refs so a long run never sees stale settings.
  const cfg = useRef(settings);
  cfg.current = settings;
  const frame = useRef({ pos: 0 });
  const transcript = useRef(session.transcript);
  transcript.current = session.transcript;
  const driver = useRef<SlideDriver | null>(null);
  const startedKey = useRef<string | null>(null);

  const dropCaptions = useCallback(() => {
    setCaptionFiles((c) => {
      if (c) { URL.revokeObjectURL(c.vttUrl); URL.revokeObjectURL(c.srtUrl); }
      return null;
    });
  }, []);

  const start = useCallback(async (runMode: RunMode = 'live', avatarParam?: string) => {
    if (driver.current || phase === 'connecting') return;
    const c = cfg.current;
    const video = runMode === 'video';
    const style = video ? c.videoStyle : c.style;
    const record = video || c.saveVideo;
    setMode(runMode);
    setStartedAt(null);
    setRunError(null);
    setTimings(null);
    rec.clear();
    dropCaptions();
    setPos(0);
    frame.current.pos = 0;
    setPhase('connecting');

    // The presenter learns the deck when the session starts, so a changed script needs a fresh session.
    const key = JSON.stringify(c.qaContext);
    if (session.status === 'live' && startedKey.current !== key) await session.stop();
    startedKey.current = key;

    const ok = await session.start('orb', avatarParam, c.qaContext);
    if (!ok) { setPhase('error'); return; }
    setPhase('live');
    // Live: open the microphone so the audience can break in (it never blocks the talk; they can still type).
    if (!video && c.micOn) await session.openMic();

    const d = new SlideDriver(
      {
        speak: style === 'improvise' ? (text) => session.cue(text) : (text) => session.speak(text, 'INTERRUPT', !video),
        showSlide: (p) => { frame.current.pos = p; setPos(p); },
        getLevel: () => session.levelRef.current,
      },
      { interruptions: !video },
    );
    driver.current = d;
    const offState = session.onAgentState((s) => d.handleAgentState(s));
    const offUser = session.onUserActivity(() => d.handleUserActivity());
    try {
      if (record) {
        await rec.begin({
          slideUrls: c.slideUrls,
          photoUrl: c.photoUrl,
          audio: session.getAudioStream(),
          getFrame: () => ({
            slideIndex: frame.current.pos,
            title: cfg.current.slideTitles[frame.current.pos] ?? '',
            layout: cfg.current.layout,
            level: session.levelRef.current,
          }),
        });
      }
      setStartedAt(Date.now());
      const res = await d.play(video ? c.videoPlaylist : c.playlist);
      setTimings(res.timings);
      await session.closeMic();
      if (record) {
        if (res.status === 'error') {
          await rec.discard();
        } else {
          const origin = rec.startedAtEpoch();
          await rec.finish();
          const cues = toCues(spokenFromSlides(res.timings, transcript.current, origin));
          if (cues.length > 0) {
            setCaptionFiles({
              vttUrl: URL.createObjectURL(new Blob([toVtt(cues)], { type: 'text/vtt' })),
              srtUrl: URL.createObjectURL(new Blob([toSrt(cues)], { type: 'application/x-subrip' })),
            });
          }
        }
      }
      if (res.status === 'error') setRunError(res.message);
      setPhase(res.status === 'error' ? 'error' : 'finished');
      // Nobody is going to talk to a video-only presenter, so stop paying for it.
      if (video) await session.stop();
    } catch (e) {
      await rec.discard();
      setRunError((e as Error).message);
      setPhase('error');
    } finally {
      offState();
      offUser();
      driver.current = null;
    }
  }, [phase, rec, session, dropCaptions]);

  /** Stop the talk. What was recorded so far is kept and can be downloaded straight away. */
  const stop = useCallback(() => { driver.current?.stop(); }, []);

  const clearVideo = useCallback(() => { dropCaptions(); rec.clear(); }, [dropCaptions, rec]);

  /** Back to the choice between presenting live and making a video. */
  const backToStart = useCallback(() => { setRunError(null); setPhase('idle'); setPos(0); frame.current.pos = 0; }, []);

  const endSession = useCallback(async () => {
    driver.current?.stop();
    await session.stop();
  }, [session]);

  // Leaving the page must not leave a talk running.
  useEffect(() => () => { driver.current?.stop(); }, []);
  useEffect(() => { if (session.status === 'idle') driver.current?.stop(); }, [session.status]);

  return { session, rec, phase, mode, startedAt, pos, setPos, runError, timings, captionFiles, start, stop, clearVideo, backToStart, endSession };
}
