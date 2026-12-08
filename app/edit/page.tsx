'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { Page } from '@/components/Page';
import { useApp } from '@/lib/app/AppProvider';
import { countWords } from '@/lib/narration/timing';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

export default function Edit() {
  const app = useApp();
  const router = useRouter();
  const { narr } = app;

  useEffect(() => { if (app.slides.length === 0 && !app.preparing) router.replace('/'); }, [app.slides.length, app.preparing, router]);
  if (app.slides.length === 0) return null;

  return (
    <Page>
      <main className="page">
        <div className="edit-head">
          <div>
            <span className="eyebrow">Script · <span className="mono">{fmt(narr.seconds)}</span></span>
            <h2>What the presenter says</h2>
            <p className="meta">Each line is the slide&apos;s key message. The presenter expands on it with the slide&apos;s own content.</p>
          </div>
          <div className="row">
            <button onClick={() => void narr.write()} disabled={narr.busy}>{narr.busy ? 'Writing…' : '✦ Rewrite with AI'}</button>
            <Link className="btn primary" href="/present">Done</Link>
          </div>
        </div>
        {narr.error && <div className="notice error" role="alert" style={{ marginBottom: 12 }}>{narr.error}</div>}

        <div className="slides">
          {app.slides.map((s, i) => {
            const line = narr.lines[s.index];
            return (
              <div key={s.index} className={`slide-row panel${line?.skip ? ' skipped' : ''}`}>
                <div className="thumb-wrap">
                  {app.slideUrls?.[i]
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img className="thumb" src={app.slideUrls[i]} alt={`Slide ${s.index}`} />
                    : <div className="thumb">{s.title ?? `Slide ${s.index}`}</div>}
                  <span className="num">{String(i + 1).padStart(2, '0')}</span>
                </div>
                <div className="stack" style={{ gap: 8 }}>
                  <textarea
                    rows={3}
                    value={line?.text ?? ''}
                    placeholder="Nothing written. The presenter will improvise from the slide text."
                    aria-label={`Script for slide ${s.index}`}
                    onChange={(e) => narr.edit(s.index, { text: e.target.value, skip: false })}
                  />
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <label className="check">
                      <input type="checkbox" checked={!!line?.skip} onChange={(e) => narr.edit(s.index, { skip: e.target.checked })} />
                      <span>Skip this slide</span>
                    </label>
                    {!line?.skip && <span className="chip mono">{countWords(line?.text ?? '')} words</span>}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </Page>
  );
}
