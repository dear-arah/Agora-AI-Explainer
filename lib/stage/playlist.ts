import { PRESENT_WORDS_PER_SLIDE, estimateSeconds } from '@/lib/narration/timing';
import type { PlayItem } from './driver';

/** Marks a message as a stage direction for the presenter, so the chat can hide it. */
export const CUE_MARKER = '[Stage cue]';

/** improvise: the presenter's own model says each slide in its own words, adapting to the conversation.
 *  script: the written narration is spoken exactly. */
export type PresentStyle = 'improvise' | 'script';

export interface PlaylistSlide {
  position: number;
  title: string | null;
  paragraphs: string[];
  notes: string;
  /** The written narration, or '' when there is none. */
  narration: string;
  skipped: boolean;
}

const roundTo5 = (n: number) => Math.round(n / 5) * 5;

/** The talking points for a slide: the narration, or failing that whatever text the slide has. */
export function talkingPoints(s: PlaylistSlide): string {
  if (s.narration.trim()) return s.narration.trim();
  return [s.title, ...s.paragraphs, s.notes].filter(Boolean).join('. ').replace(/\s+/g, ' ').trim().slice(0, 600);
}

const clip = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

export interface CueSlide {
  position: number;
  total: number;
  title: string | null;
  /** The written script line, used as the key message. May be empty. */
  keyMessage: string;
  /** The text on the slide (bullets, table rows). */
  slideText: string[];
  notes: string;
  prevTitle: string | null;
  isFirst: boolean;
  isLast: boolean;
  words: number;
}

/**
 * A stage direction for one slide. It gives the presenter the script line as the key message plus the slide's
 * own text and speaker notes, so it can explain the slide with its real specifics rather than repeat one sentence.
 */
export function presentCue(s: CueSlide): string {
  const n = s.position + 1;
  const parts = [`${CUE_MARKER} Present slide ${n} of ${s.total}${s.title ? ` ("${s.title}")` : ''} now.`];
  if (s.keyMessage.trim()) parts.push(`Key message: ${s.keyMessage.trim()}`);
  if (s.slideText.length) parts.push(`On the slide: ${clip(s.slideText.join(' | '), 500)}`);
  if (s.notes.trim()) parts.push(`Speaker notes: ${clip(s.notes.trim(), 300)}`);
  let how =
    `Explain it in your own words and take the time it deserves: about ${s.words} words for a full slide, up to ${s.words + 40} if it is dense with data, ` +
    'just a sentence or two for a title or closing slide. Cover the key message, the specific details that support it (numbers, names, dates), ' +
    'and what they mean for this audience.';
  if (s.isFirst) how += ' Open the talk briefly.';
  else if (s.prevTitle) how += ` Move on naturally from "${clip(s.prevTitle, 80)}".`;
  if (s.isLast) how += ' Close the talk briefly.';
  parts.push(how);
  parts.push('Do not say the slide number, do not read the slide word for word, and do not ask the audience a question. If the audience asked something earlier, tie it in.');
  return parts.join(' ');
}

export function resumeCue(s: { position: number }): string {
  return (
    `${CUE_MARKER} You were interrupted during slide ${s.position + 1}. ` +
    `In at most 30 words, finish what you had not yet said about it, without repeating your last answer, then stop.`
  );
}

/**
 * What to say, slide by slide, with skipped and empty slides left out. `wordsPerSlide` is the deck's per-slide
 * aim; an improvised slide aims for that, within 15 to 120 words. There is no cap on the whole video.
 */
export function buildPlaylist(slides: PlaylistSlide[], style: PresentStyle, wordsPerSlide = PRESENT_WORDS_PER_SLIDE): PlayItem[] {
  const spoken = slides.filter((s) => !s.skipped && talkingPoints(s));
  return spoken.map((s, i) => {
    const points = talkingPoints(s);
    if (style === 'script') return { position: s.position, text: points, expectedSeconds: estimateSeconds(points) };
    const words = Math.min(120, Math.max(15, roundTo5(wordsPerSlide)));
    const prev = spoken[i - 1];
    return {
      position: s.position,
      text: presentCue({
        position: s.position, total: slides.length, title: s.title, keyMessage: s.narration,
        slideText: s.paragraphs, notes: s.notes, prevTitle: prev?.title ?? null,
        isFirst: i === 0, isLast: i === spoken.length - 1, words,
      }),
      raw: true,
      resumeText: resumeCue({ position: s.position }),
      expectedSeconds: (words / 150) * 60,
    };
  });
}
