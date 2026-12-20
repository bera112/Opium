import { useRef, useState } from 'react';
import { Orb } from './Orb';
import { gsap, useGSAP, reducedMotion } from '../lib/motion';

/**
 * Opening moment. The orb blooms out of the dark, a ring of light ripples
 * out, it blinks awake and the name rises beneath it. Then the orb flies up
 * into its place in the header while the app fades in underneath, so the logo
 * you see while you use the app is the same one that greeted you.
 * Tap to skip. Reduced motion gets a short cross-fade.
 */
export function Launch({ onDone }: { onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [gone, setGone] = useState(false);
  const tl = useRef<gsap.core.Timeline | null>(null);

  useGSAP(
    () => {
      const el = root.current;
      if (!el) return;
      document.documentElement.classList.add('launching');
      const finish = () => {
        document.documentElement.classList.remove('launching');
        setGone(true);
        onDone();
      };

      if (reducedMotion()) {
        tl.current = gsap.timeline({ onComplete: finish }).to(el, { autoAlpha: 0, duration: 0.3, delay: 0.5 });
        return;
      }

      const orb = el.querySelector<HTMLElement>('.launch-orb')!;
      const ring = el.querySelectorAll<HTMLElement>('.launch-ring');
      const word = el.querySelector<HTMLElement>('.launch-word')!;
      const eyes = el.querySelectorAll<SVGElement>('.orb-eyes');

      const t = gsap.timeline({ onComplete: finish, defaults: { ease: 'power3.out' } });
      tl.current = t;
      t.fromTo(orb, { scale: 0.35, autoAlpha: 0, filter: 'blur(14px)' }, { scale: 1, autoAlpha: 1, filter: 'blur(0px)', duration: 0.75, ease: 'back.out(1.5)' })
        .fromTo(ring, { scale: 0.55, autoAlpha: 0.55 }, { scale: 2.4, autoAlpha: 0, duration: 1.1, stagger: 0.18, ease: 'power2.out' }, 0.25)
        .to(eyes, { scaleY: 0.1, duration: 0.08, yoyo: true, repeat: 1, ease: 'power1.inOut', transformOrigin: '50% 50%' }, 0.8)
        .fromTo(word, { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5 }, 0.55)
        .addLabel('fly', 1.3)
        .to(word, { y: -6, autoAlpha: 0, duration: 0.25, ease: 'power2.in' }, 'fly');

      // Fly into the header logo if it is on screen, otherwise just lift away.
      t.add(() => {
        const target = document.querySelector<HTMLElement>('header.top .logo-mark');
        const r = target?.getBoundingClientRect();
        const o = orb.getBoundingClientRect();
        const visible = r && r.width > 0 && r.top >= 0 && getComputedStyle(target!).display !== 'none';
        const fly = visible
          ? { x: r.left + r.width / 2 - (o.left + o.width / 2), y: r.top + r.height / 2 - (o.top + o.height / 2), scale: r.width / o.width }
          : { y: -40, scale: 0.6, autoAlpha: 0 };
        gsap.to(orb, { ...fly, duration: 0.7, ease: 'power3.inOut' });
      }, 'fly+=0.1');
      t.to(el.querySelector('.launch-bg'), { autoAlpha: 0, duration: 0.55, ease: 'power2.inOut' }, 'fly+=0.3')
        .to({}, { duration: 0.5 }, 'fly+=0.3');
    },
    { scope: root },
  );

  if (gone) return null;
  return (
    <div
      ref={root}
      className="launch"
      aria-hidden="true"
      onPointerDown={() => tl.current?.timeScale(4)}
    >
      <div className="launch-bg" />
      <div className="launch-stage">
        <span className="launch-ring" />
        <span className="launch-ring" />
        <span className="launch-orb">
          <Orb size={132} mood="hello" />
        </span>
        <span className="launch-word">Hanger</span>
      </div>
    </div>
  );
}
