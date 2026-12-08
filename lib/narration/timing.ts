/** Narration is aimed at about 150 spoken words a minute. Measure it with the chosen voice. */
export const WORDS_PER_MINUTE = 150;
/** Silence between slides that have narration, in seconds. */
export const SLIDE_PAUSE_SECONDS = 0.8;
/**
 * Words the written script aims for per slide: two to four spoken sentences. There is no cap on the whole
 * video; a longer deck makes a longer video.
 */
export const SCRIPT_WORDS_PER_SLIDE = 45;
/** Words the presenter aims for when it improvises a full slide; a dense slide may take more, a title less. */
export const PRESENT_WORDS_PER_SLIDE = 70;

export const countWords = (text: string): number => text.split(/\s+/).filter(Boolean).length;

export const estimateSeconds = (text: string, wpm = WORDS_PER_MINUTE): number => (countWords(text) / wpm) * 60;

/** Total video length: speech plus one pause per narrated slide. Slides with no narration add nothing. */
export function totalSeconds(narrations: string[], pause = SLIDE_PAUSE_SECONDS): number {
  return narrations
    .filter((n) => n.trim())
    .reduce((sum, n) => sum + estimateSeconds(n) + pause, 0);
}

/** The script length per slide. The slide count no longer shrinks it: richer is better than shorter. */
export function wordBudget(_slideCount: number): number {
  return SCRIPT_WORDS_PER_SLIDE;
}
