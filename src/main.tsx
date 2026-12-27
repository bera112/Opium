import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { savedCloset } from './lib/store';
import './styles.css';
import './stage.css';
import './scene.css';
import './teal.css';
import { settle } from './lib/move';
import { openPhotos } from './lib/photobox';
import { followTextSize, interceptExternalLinks } from './lib/native';

interceptExternalLinks();
void followTextSize();

// The old web address sends people (and their closet) to the new one before the app starts.
void settle().then(async (leaving) => {
  if (leaving) return;
  await openPhotos(savedCloset());
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
});

// The keyboard must never cover the field you're typing in. On touch screens, while a
// field has focus: hide the floating tab bar, and once the keyboard is up, scroll the
// field into the visible area (the chat box is pinned above the keyboard already).
if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
  const isField = (el: EventTarget | null): el is HTMLElement =>
    el instanceof HTMLElement && (el.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]), textarea, select') || el.isContentEditable);
  document.addEventListener('focusin', (e) => {
    if (!isField(e.target)) return;
    const field = e.target;
    document.documentElement.classList.add('kb');
    window.setTimeout(() => {
      if (document.activeElement !== field || field.closest('.ask-composer')) return;
      const vv = window.visualViewport;
      const r = field.getBoundingClientRect();
      const bottom = vv ? vv.height + vv.offsetTop : window.innerHeight;
      if (r.bottom > bottom - 16 || r.top < 0) field.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 350);
  });
  document.addEventListener('focusout', (e) => {
    if (isField(e.target)) window.setTimeout(() => !isField(document.activeElement) && document.documentElement.classList.remove('kb'), 50);
  });
}
