import { describe, expect, it } from 'vitest';
import { CUE_MARKER, buildPlaylist, presentCue, resumeCue, talkingPoints, type PlaylistSlide } from '@/lib/stage/playlist';

const slide = (over: Partial<PlaylistSlide> = {}): PlaylistSlide => ({
  position: 0, title: 'Growth', paragraphs: ['Users up 32%'], notes: '', narration: 'Users grew by thirty-two percent this quarter.', skipped: false, ...over,
});

describe('talkingPoints', () => {
  it('prefers the written narration', () => {
    expect(talkingPoints(slide())).toBe('Users grew by thirty-two percent this quarter.');
  });
  it('falls back to the slide text and notes when there is no narration', () => {
    expect(talkingPoints(slide({ narration: '', notes: 'Say thanks.' }))).toBe('Growth. Users up 32%. Say thanks.');
  });
  it('caps a long fallback', () => {
    expect(talkingPoints(slide({ narration: '', paragraphs: ['x'.repeat(2000)] })).length).toBe(600);
  });
});

describe('buildPlaylist', () => {
  const slides = [slide(), slide({ position: 1, title: null, narration: '', paragraphs: [], notes: '' }), slide({ position: 2, skipped: true })];

  it('leaves out skipped slides and slides with nothing to say', () => {
    expect(buildPlaylist(slides, 'script').map((i) => i.position)).toEqual([0]);
  });

  it('script style speaks the narration exactly, with no resume', () => {
    const [item] = buildPlaylist(slides, 'script');
    expect(item.text).toBe('Users grew by thirty-two percent this quarter.');
    expect(item.raw).toBeUndefined();
    expect(item.resumeText).toBeUndefined();
  });

  it('improvise style sends a cue, as one piece, with a resume cue', () => {
    const [item] = buildPlaylist(slides, 'improvise');
    expect(item.raw).toBe(true);
    expect(item.text).toContain(CUE_MARKER);
    expect(item.text).toContain('Present slide 1 of 3 ("Growth")');
    expect(item.text).toContain('Users grew by thirty-two percent');
    expect(item.resumeText).toContain('interrupted during slide 1');
    expect(item.expectedSeconds).toBeGreaterThan(0);
  });

  it('lets the presenter take the time a slide deserves, within 15 to 120 words', () => {
    expect(buildPlaylist([slide({ narration: 'Hi there.' })], 'improvise')[0].text).toContain('about 70 words for a full slide, up to 110 if it is dense');
    expect(buildPlaylist([slide({})], 'improvise', 12)[0].text).toContain('about 15 words');
    expect(buildPlaylist([slide({})], 'improvise', 200)[0].text).toContain('about 120 words');
    expect(buildPlaylist([slide({})], 'improvise')[0].text).toContain('a sentence or two for a title or closing slide');
  });

  it('gives the presenter the slide text and speaker notes, not just the script line', () => {
    const [item] = buildPlaylist([slide({ notes: 'Mention the new onboarding flow.' })], 'improvise');
    expect(item.text).toContain('Key message: Users grew by thirty-two percent this quarter.');
    expect(item.text).toContain('On the slide: Users up 32%');
    expect(item.text).toContain('Speaker notes: Mention the new onboarding flow.');
  });

  it('opens on the first slide, links from the previous one, and closes on the last', () => {
    const items = buildPlaylist(
      [slide({ position: 0, title: 'Intro' }), slide({ position: 1, title: 'Growth' }), slide({ position: 2, title: 'Thanks' })],
      'improvise',
    );
    expect(items[0].text).toContain('Open the talk briefly');
    expect(items[1].text).toContain('Move on naturally from "Intro"');
    expect(items[2].text).toContain('Close the talk briefly');
  });

  it('improvises from slide text when there is no script line', () => {
    const [item] = buildPlaylist([slide({ narration: '' })], 'improvise');
    expect(item.text).not.toContain('Key message');
    expect(item.text).toContain('On the slide: Users up 32%');
  });
});

describe('cues', () => {
  const base = { position: 1, total: 4, title: null, keyMessage: 'Pricing.', slideText: [], notes: '', prevTitle: null, isFirst: false, isLast: false, words: 40 };

  it('tell the presenter not to say the slide number, read the slide out, or quiz the audience', () => {
    const c = presentCue(base);
    expect(c).toContain('Present slide 2 of 4 now');
    expect(c).toContain('Do not say the slide number');
    expect(c).toContain('do not read the slide word for word');
    expect(c).toContain('do not ask the audience a question');
  });

  it('keep long slide text and notes short', () => {
    const c = presentCue({ ...base, slideText: ['x'.repeat(2000)], notes: 'y'.repeat(2000) });
    expect(c.length).toBeLessThan(1400);
  });

  it('keep the resume short', () => {
    expect(resumeCue({ position: 0 })).toContain('at most 30 words');
  });
});
