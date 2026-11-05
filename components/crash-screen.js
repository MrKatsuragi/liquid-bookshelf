"use client";
import { useEffect, useState } from 'react';
import { createTranslator, normalizeAppLanguage } from '@/lib/i18n';

// Shown when the page crashes: one short message in the middle and a Refresh button.
// The page only reloads when the reader asks for it.
function crashLanguage() {
  try {
    const saved = localStorage.getItem('liquid_bookshelf_language');
    if (saved) return normalizeAppLanguage(saved);
  } catch { /* Storage may be unavailable. */ }
  return normalizeAppLanguage(((typeof navigator !== 'undefined' && navigator.language) || 'en').slice(0, 2).toLowerCase());
}

export default function CrashScreen({ error }) {
  const [t, setT] = useState(() => createTranslator('en'));
  useEffect(() => { setT(() => createTranslator(crashLanguage())); }, []);
  useEffect(() => { if (error) console.error(error); }, [error]);
  return (
    <main className="crash-screen" role="alert">
      <div className="crash-card">
        <h1>{t('crashTitle')}</h1>
        <p>{t('crashBody')}</p>
        <button type="button" className="primary-button" onClick={() => window.location.reload()}>{t('crashRefresh')}</button>
      </div>
    </main>
  );
}
