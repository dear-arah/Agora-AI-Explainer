'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Page } from '@/components/Page';
import { useApp } from '@/lib/app/AppProvider';

export default function Upload() {
  const app = useApp();
  const router = useRouter();
  const [over, setOver] = useState(false);
  const working = Boolean(app.preparing);
  const locked = working;

  // Once the slides are drawn and the script is drafted, go straight to the presenter.
  useEffect(() => { if (app.ready) router.push('/present'); }, [app.ready, router]);

  // Developer aid: /?deck=sample (or deck1 for a local file).
  const [auto] = useState(() => (typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('deck')));
  useEffect(() => {
    if (auto && !working && app.slides.length === 0 && !app.error) void app.openSample(auto);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto]);

  const pick = (list: FileList | File[] | null) => {
    const files = Array.from(list ?? []);
    if (files.length && !locked) void app.openDeck(files);
  };

  return (
    <Page>
      <main className="hero">
        <div className="hero-orb" aria-hidden>
          <span className="ring" /><span className="ring" /><span className="ring" />
          <span className="arc" /><span className="arc b" />
          <span className="sphere" />
          <span className="spark" style={{ top: '18%', left: '8%' }} />
          <span className="spark" style={{ bottom: '12%', right: '14%', opacity: 0.6 }} />
        </div>

        <h1>Your slides, <b>presented</b>.</h1>
        <p className="sub">Upload a PowerPoint. An AI presenter explains it live, and you download the video.</p>

        <label
          className={`drop${over ? ' over' : ''}`}
          aria-disabled={locked}
          onDragOver={(e) => { e.preventDefault(); if (!locked) setOver(true); }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}
        >
          <span className="btn primary big">
            <svg className="icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 11v2.5h11V11" /></svg>
            Choose PowerPoint
          </span>
          <span className="meta">or drop a .pptx or .pdf here</span>
          <input type="file" accept=".pptx,.pdf" multiple hidden disabled={locked} onChange={(e) => { pick(e.target.files); e.target.value = ''; }} />
        </label>

        {working && (
          <>
            <div className="progress" role="progressbar" aria-label="Preparing"><i /></div>
            <p className="status"><i className="led busy" />{app.preparing}</p>
          </>
        )}
        {app.error && <div className="notice error" role="alert">{app.error}</div>}
        {app.warning && !working && <div className="notice warn">{app.warning}</div>}

        {!working && (
          <div className="features">
            <span className="chip">Script by Gemini</span>
            <span className="chip">Live voice on Agora</span>
            <span className="chip">MP4 with captions</span>
          </div>
        )}

        <button className="ghost" disabled={locked} onClick={() => void app.openSample()}>Try the sample deck →</button>
      </main>
    </Page>
  );
}
