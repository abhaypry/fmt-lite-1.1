// "New version" popup: a running app (browser tab or the Android app) checks version.json of the
// deployed site and, when a newer build is out, asks to update. Update reloads with ?v=<id>, a
// new URL, so the browser / WebView cache cannot serve the old index.html.
import { useEffect, useRef, useState } from 'react';
import { MsgBox } from './components/fmt';

const EVERY = 5 * 60 * 1000;           // check every 5 minutes, and when the app comes back to the front
const SNOOZE = 30 * 60 * 1000;         // "Later" asks again after 30 minutes

async function latest(): Promise<string | null> {
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) return null;
    return (await r.json())?.id || null;
  } catch { return null; }
}

export function goUpdate(id: string) {
  const u = new URL(location.href);
  u.searchParams.set('v', id.replace(/\D/g, '').slice(0, 14));
  location.replace(u.toString());
}

export function UpdatePrompt() {
  const [ready, setReady] = useState<string | null>(null);
  const snoozed = useRef(0);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    // drop the ?v= left by the last update from the address
    const u = new URL(location.href);
    if (u.searchParams.has('v')) { u.searchParams.delete('v'); history.replaceState(history.state, '', u.toString()); }
    let busy = false;
    const check = async () => {
      if (busy || document.hidden || Date.now() < snoozed.current) return;
      busy = true;
      const id = await latest();
      busy = false;
      if (id && id !== __BUILD_ID__) setReady(id);
    };
    const t = setInterval(check, EVERY);
    const vis = () => { if (!document.hidden) check(); };
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('online', check);
    setTimeout(check, 3000);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis); window.removeEventListener('online', check); };
  }, []);
  if (!ready) return null;
  return <MsgBox title="Update available" icon="i"
    text="A new version of Sodabook is ready. Save your work, then press Update to load it."
    btns={[
      { t: '&Update', def: true, on: () => goUpdate(ready) },
      { t: '&Later', on: () => { snoozed.current = Date.now() + SNOOZE; setReady(null); } },
    ]} />;
}
