import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { savedPointers } from './lib/store';
import './styles.css';
import './stage.css';
import './scene.css';
import './teal.css';
import grain from './assets/grain.webp';
import { wallFirst } from './lib/storeCut';
import { settle } from './lib/move';
import { keepForOffline } from './lib/offline';
import { openPhotos } from './lib/photobox';
import { followTextSize, interceptExternalLinks } from './lib/native';

interceptExternalLinks();
void followTextSize();

// The headline type and the wood behind everything, before any photos, so they're there when the opening ends.
const wood = new Image();
wood.fetchPriority = 'high';
wood.src = grain;
wallFirst(wood.decode());
void document.fonts?.load('700 20px Unbounded').catch(() => {});

// The old web address sends people (and their closet) to the new one before the app starts.
void settle().then(async (leaving) => {
  if (leaving) return;
  await openPhotos(savedPointers());
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  keepForOffline();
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
  // iPhones slide the keyboard over the page instead of making the page shorter, so the app measures how much
  // is covered and lifts the chat box and the bottom of open sheets by that much.
  const vv = window.visualViewport;
  const lift = () => {
    const covered = vv && vv.scale < 1.05 && document.documentElement.classList.contains('kb') ? window.innerHeight - vv.height - vv.offsetTop : 0;
    document.documentElement.style.setProperty('--covered', `${covered > 60 ? Math.round(covered) : 0}px`);
  };
  vv?.addEventListener('resize', lift);
  vv?.addEventListener('scroll', lift);
  document.addEventListener('focusout', (e) => {
    if (isField(e.target)) window.setTimeout(() => {
      if (isField(document.activeElement)) return;
      document.documentElement.classList.remove('kb');
      lift();
    }, 50);
  });
}
