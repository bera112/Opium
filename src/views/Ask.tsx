import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Item } from '../types';
import { ConsentDeclined } from '../lib/consent';
import { FIND } from '../lib/ahead';
import type { AssistantAction, AssistantContext, AssistantTurn } from '../lib/assistant';
import { NotConfigured } from '../lib/ai';
import { scoreOutfit, sortBySlot, stillNeeds } from '../lib/outfits';
import { PIECE, processPhoto, processPieces, smaller } from '../lib/image';
import { price } from '../lib/money';
import { shopClicked, shopLink } from '../lib/buy';
import { ItemArt } from '../components/GarmentArt';
import { FilePick } from '../components/FilePick';
import { onRails, StoredArt } from '../components/Rails';
import { OutfitBoard } from '../components/OutfitBoard';
import { Icon } from '../components/Icon';
import { FirstPieces } from '../components/FirstPieces';
import { OrbStage } from '../components/OrbStage';
import { setAiBusy } from '../lib/aiBusy';
import { gsap, useGSAP, reducedMotion } from '../lib/motion';
import { ChatDrawer } from '../components/ChatDrawer';
import { chatTitle, type ChatThread } from '../lib/store';

type Brain = typeof import('../lib/brain');
let loading: Promise<Brain> | undefined;
/** Asked for as soon as the first screen is up, so it's there before the first question. A failed try doesn't count. */
const brain = () =>
  (loading ??= import('../lib/brain').catch((e) => {
    loading = undefined;
    throw e;
  }));

/** Said when the AI fails and the on-device stylist steps in. */
const SPARE = 'No word from the AI. This is from your device.';
const same = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));
/** The "plan this" action belonging to one outfit card, so its button can sit on the card. */
const planFor = (t: AssistantTurn, ids: string[]) => t.actions?.find((a) => a.type === 'plan' && same(a.itemIds, ids));
/** Everything else goes under the answer. */
/** The days of a planned week that aren't in the calendar yet. */
const toPlan = (t: AssistantTurn, plans: AssistantContext['plans'] = {}) =>
  (t.actions ?? []).flatMap((a) => (a.type === 'plan' && t.outfits?.some((o) => same(a.itemIds, o.itemIds)) && !same(plans[a.day] ?? [], a.itemIds) ? [{ day: a.day, itemIds: a.itemIds }] : []));
/** Everything in the photo has been added since: no second "Add to my closet". */
const added = (t: AssistantTurn, mine: Item[]) => !!t.seen?.length && t.seen.every((s) => mine.some((i) => i.shape === s.shape && (i.addedAt ?? 0) > s.addedAt));
const loose = (t: AssistantTurn, mine: Item[]) => (t.actions ?? []).filter((a) => (a.type !== 'plan' || !t.outfits?.some((o) => same(a.itemIds, o.itemIds))) && (a.type !== 'addToCloset' || !added(t, mine)));

interface Props {
  ctx: AssistantContext;
  turns: AssistantTurn[];
  setTurns: (t: AssistantTurn[]) => void;
  /** Claude is reachable (artifact sampling or the server). */
  ai: boolean;
  wished: Set<string>;
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  onPlanAll: (days: { day: string; itemIds: string[] }[]) => void;
  onSaveOutfit: (items: Item[], score: number, reasons: string[]) => void;
  onToggleWish: (item: Item) => void;
  /** Runs a button the assistant offered. Store searches resolve to results shown in the chat. */
  onAction: (a: AssistantAction, photo?: string[]) => Promise<Item[] | void>;
  onPhotos: (files: File[]) => void;
  onManual: () => void;
  /** Today's outfit, shown above the suggestions. */
  today?: ReactNode;
  /** Earlier conversations, newest first. */
  chats: ChatThread[];
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  /** Text to start the composer with (e.g. a search that found nothing). */
  draft?: string;
  /** Open the past-chats drawer from outside (a swipe from the left on Ask). */
  drawerSignal?: number;
}

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const SpeechAPI = (typeof window !== 'undefined' &&
  ((window as unknown as { SpeechRecognition?: new () => Recognition }).SpeechRecognition ??
    (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition)) as (new () => Recognition) | undefined;

export function Ask(p: Props) {
  const { ctx, turns } = p;
  const [text, setText] = useState(p.draft ?? '');
  const [busy, setBusy] = useState(false);
  /** The reply as Claude writes it (artifact only). */
  const [live, setLiveState] = useState('');
  const streamed = useRef(false);
  const setLive = useCallback((t: string) => {
    if (t) streamed.current = true;
    setLiveState(t);
  }, []);
  const stop = useRef<AbortController>();
  const [fresh, setFresh] = useState(-1);
  useEffect(() => {
    setAiBusy(busy);
    return () => setAiBusy(false);
  }, [busy]);
  const [error, setError] = useState<string>();
  const [photo, setPhoto] = useState<{ full: string; thumb: string; file?: File }>();
  /** The last photo sent, kept in memory so "Add to my closet" can use it. */
  const lastPhoto = useRef<{ full: string; at: number }>();
  const [running, setRunning] = useState<string>();
  /** The question box has focus: show ideas for what to ask instead of today's outfit. */
  const [asking, setAsking] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [listening, setListening] = useState(false);
  useEffect(() => {
    if (p.drawerSignal) setDrawer(true);
  }, [p.drawerSignal]);
  const rec = useRef<Recognition | null>(null);

  // Talk instead of type: speech fills the box, you check it and send.
  function listen() {
    if (!SpeechAPI) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new SpeechAPI();
    r.lang = navigator.language || 'en-US';
    r.interimResults = true;
    r.continuous = false;
    const before = text ? `${text.trimEnd()} ` : '';
    r.onresult = (e) => {
      let said = '';
      for (let i = 0; i < e.results.length; i++) said += e.results[i][0].transcript;
      setText(before + said);
    };
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('Microphone access is off. Allow it in your browser or Settings, or type instead.');
      else if (e.error !== 'no-speech' && e.error !== 'aborted') setError('Couldn’t hear that. Try again or type instead.');
    };
    r.onend = () => {
      setListening(false);
      input.current?.focus();
    };
    rec.current = r;
    setError(undefined);
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }
  useEffect(() => () => rec.current?.stop(), []);
  useEffect(() => {
    const t = setTimeout(() => void brain().catch(() => {}), 1200);
    return () => clearTimeout(t);
  }, []);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  const wasBusy = useRef(false);
  useEffect(() => {
    const answered = wasBusy.current && !busy;
    wasBusy.current = busy;
    const mine = answered ? end.current?.parentElement?.querySelectorAll('.bubble.me') : undefined;
    // A new answer is read from its start: bring your question to the top, not the last outfit.
    if (mine?.length) mine[mine.length - 1].scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (turns.length || busy) void end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    else window.scrollTo({ top: 0 });
  }, [turns.length, busy]);

  const favourite = useMemo(() => [...ctx.wardrobe].sort((a, b) => (b.worn ?? 0) - (a.worn ?? 0))[0], [ctx.wardrobe]);

  const nudges = ctx.shopNudges !== false;
  const starters = [
    'Plan my week',
    nudges ? 'What should I buy next?' : 'What am I not wearing?',
    ...(favourite ? [`New ways to wear my ${favourite.name.toLowerCase()}`] : []),
    'Pack for a weekend away',
  ].slice(0, ctx.wardrobe.length < 3 ? 0 : 3);

  /** Without AI, a photo is read by the phone's own clothes recognizer. */
  async function onDevice(b: Brain, question: string, shot?: { full: string; file?: File }): Promise<AssistantTurn> {
    if (shot?.file) {
      try {
        const found = (await processPieces(shot.file, PIECE)).filter((f) => f.cutout && f.shapes?.length).slice(0, 5);
        const seen = await Promise.all(found.map(async (f, n) => b.seenItem({ ...f, dataUrl: await smaller(f.dataUrl, 420) }, `${Date.now().toString(36)}${n}`)));
        if (seen.length) return b.photoAnswer(question, ctx, seen);
      } catch {
        /* the plain answer below still helps */
      }
    }
    return (shot ? undefined : b.photoFollowUp(question, ctx, turns)) ?? b.localAnswer(question, ctx, shot?.full, turns);
  }

  async function send(q: string) {
    const question = q.trim() || (photo ? FIND : '');
    if (!question || busy) return;
    const shot = photo;
    const mine: AssistantTurn = { role: 'user', content: question, image: shot?.thumb, at: Date.now() };
    const history = [...turns, mine];
    p.setTurns(history);
    setText('');
    setPhoto(undefined);
    if (shot) lastPhoto.current = { full: shot.full, at: mine.at! };
    setBusy(true);
    // On a phone, put the keyboard away so it doesn't cover the answer.
    if (window.matchMedia?.('(pointer: coarse)').matches) input.current?.blur();
    setError(undefined);
    streamed.current = false;
    const started = Date.now();
    let answer: AssistantTurn;
    let b: Brain;
    try {
      b = await brain();
    } catch {
      setError('Couldn’t load the stylist. Check your connection, then try again.');
      p.setTurns(turns);
      setText(question);
      setPhoto(shot);
      setBusy(false);
      return;
    }
    try {
      const hang = shot ? undefined : b.hanging(question, ctx, turns);
      // Someone in trouble never waits for the AI.
      if (b.careFor(question)) answer = b.localAnswer(question, ctx);
      else if (hang) answer = hang;
      else if (p.ai) {
        stop.current = new AbortController();
        answer = await b.askAssistant(ctx, history, shot?.full, setLive, stop.current.signal);
      } else answer = await onDevice(b, question, shot);
    } catch (e) {
      const why = (e as Error).message;
      // Busy, over the limit or no signal: this device can still answer most things, and says that it did.
      const own = p.ai && (e instanceof NotConfigured || !stop.current?.signal.aborted) ? await onDevice(b, question, shot) : undefined;
      if (own && (e instanceof NotConfigured || !b.LOST.test(own.content))) {
        answer = own;
        if (!(e instanceof NotConfigured)) setError(e instanceof ConsentDeclined ? why : SPARE);
      } else {
        setError(why);
        p.setTurns(turns);
        setText(question);
        setBusy(false);
        setLive('');
        return;
      }
    }
    stop.current = undefined;
    // An instant on-device answer still thinks for a moment, like a person would:
    // longer questions get a little longer. Never more than about three seconds.
    const think = answer.source === 'ai' ? 0 : Math.min(3200, Math.max(1500, 1200 + question.length * 18)) + Math.random() * 400;
    const wait = think - (Date.now() - started);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    let done = [...history, answer];
    // A streamed reply is already on screen: don't type it out a second time.
    setFresh(streamed.current ? -1 : done.length - 1);
    setLive('');
    p.setTurns(done);
    setBusy(false);
    // A store search the assistant asked for runs straight away: it only reads.
    const search = answer.actions?.find((a) => a.type === 'search');
    if (search && ctx.canSearch) {
      setRunning(`${done.length - 1}:search`);
      try {
        const results = await p.onAction(search, shotFor(history, done.length - 1));
        if (results?.length) {
          done = done.map((t, n) => (n === done.length - 1 ? { ...t, results, actions: t.actions?.filter((a) => a !== search) } : t));
          p.setTurns(done);
        }
      } finally {
        setRunning(undefined);
      }
    }
  }

  /** The photo an answer is about: as you sent it, or the pieces cut out of it once the app was closed in between. */
  function shotFor(list: AssistantTurn[], answer: number): string[] | undefined {
    const asked = list.slice(0, answer).reverse().find((t) => t.role === 'user' && t.image);
    if (!asked) return undefined;
    if (lastPhoto.current && lastPhoto.current.at === asked.at) return [lastPhoto.current.full];
    return turns[answer]?.seen?.flatMap((i) => i.image ?? []) ?? (asked.image ? [asked.image] : undefined);
  }

  async function act(a: AssistantAction, turnIndex: number) {
    const key = `${turnIndex}:${a.label}`;
    setRunning(key);
    try {
      const results = await p.onAction(a, shotFor(turns, turnIndex));
      if (results?.length) p.setTurns(turns.map((t, n) => (n === turnIndex ? { ...t, results } : t)));
      // Done once is enough.
      if (a.type === 'save' || a.type === 'away' || a.type === 'remove' || (a.type === 'wear' && a.day)) p.setTurns(turns.map((t, n) => (n === turnIndex ? { ...t, actions: a.type === 'save' ? t.actions?.filter((x) => x !== a) : undefined } : t)));
      if (a.type === 'city') p.setTurns([...turns.map((t, n) => (n === turnIndex ? { ...t, actions: undefined } : t)), { role: 'assistant', content: `Done. From now on I check the weather in ${a.city} every day. You can change it in Settings.`, source: 'device', at: Date.now(), followUps: ['What should I wear today?', 'What’s the weather?'] }]);
      if (a.type === 'own') p.setTurns([...turns.map((t, n) => (n === turnIndex ? { ...t, actions: t.actions?.filter((x) => x !== a) } : t)), { role: 'assistant', content: a.names.length > 1 ? 'They’re in your closet.' : 'It’s in your closet.', source: 'device', at: Date.now(), followUps: ['What should I wear today?', `What goes with my ${a.names[0]}?`] }]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRunning(undefined);
    }
  }

  async function pick(files: File[]) {
    if (!files[0]) return;
    try {
      const [full, thumb] = await Promise.all([processPhoto(files[0], 1100), processPhoto(files[0], 240)]);
      setPhoto({ full: full.dataUrl, thumb: thumb.dataUrl, file: files[0] });
      input.current?.focus();
    } catch {
      setError('That photo couldn’t be opened. Try another one.');
    }
  }

  const resolve = (ids: string[]) => sortBySlot(ids.map(ctx.lookup).filter((i): i is Item => !!i));
  const empty = turns.length === 0;

  return (
    <div className={`ask ${empty ? 'is-empty' : ''}`}>
      <div className="ask-head">
        {(p.chats.length > 0 || !empty) && (
          <button className="icon-btn" onClick={() => setDrawer(true)} aria-label="Chats" aria-expanded={drawer} title="Chats">
            <Icon name="menu" size={20} />
          </button>
        )}
        <h1 className="sr-only">Ask</h1>
        {!empty && (
          <button className="icon-btn" onClick={p.onNewChat} aria-label="New chat" title="New chat">
            <Icon name="newChat" size={19} />
          </button>
        )}
      </div>

      <ChatDrawer
        open={drawer}
        chats={p.chats}
        current={empty ? undefined : chatTitle(turns)}
        onClose={closeDrawer}
        onOpen={(id) => {
          setFresh(-1);
          p.onOpenChat(id);
          setError(undefined);
          setDrawer(false);
        }}
        onDelete={p.onDeleteChat}
        onNew={() => {
          setFresh(-1);
          p.onNewChat();
          setError(undefined);
          setDrawer(false);
          setTimeout(() => input.current?.focus(), 300);
        }}
      />

      {empty && (
        <section className="ask-home">
          {asking && (
            <div className="ask-orb">
              <OrbStage size={120} />
            </div>
          )}
          {asking ? (
          <div className="ask-examples">
            <ul className="ask-suggest">
              {starters.map((q) => (
                <li key={q}>
                  <button onPointerDown={(e) => e.preventDefault()} onClick={() => (input.current?.blur(), send(q))}>
                    <span>{q}</span>
                    <Icon name="arrowRight" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          ) : (
            p.today
          )}
          {!asking && (
            <div className="first-piece">
              <FirstPieces
                title={ctx.wardrobe.length ? 'Almost there' : 'Let’s meet your clothes'}
                text={ctx.wardrobe.length ? `Add ${stillNeeds(ctx.wardrobe) || 'a few more pieces'}, and today’s outfit shows up here.` : 'Take photos, or just tell me below: “white tee, blue jeans, black boots”.'}
                onPhotos={p.onPhotos}
                onManual={p.onManual}
              />
            </div>
          )}

        </section>
      )}

      <p className="sr-only" role="status" aria-live="polite">
        {busy ? 'Thinking' : turns[turns.length - 1]?.role === 'assistant' ? turns[turns.length - 1].content : ''}
      </p>
      <div className="ask-log">
        {turns.map((t, n) =>
          t.role === 'user' ? (
            <div key={n} className="bubble me">
              {t.image && <img src={t.image} alt="Your photo" />}
              <p>{t.content}</p>
            </div>
          ) : (
            <div key={n} className={`bubble them ${n === fresh ? 'fresh' : ''}`}>
              <RevealText text={t.content} animate={n === fresh} />
              {t.source === 'device' && n === turns.findIndex((x) => x.source === 'device') && <small className="offline-note">Answered on this device, without AI</small>}
              {t.outfits?.map((o, k) => {
                const items = resolve(o.itemIds);
                const s = scoreOutfit(items);
                const plan = planFor(t, o.itemIds);
                // A whole week is a list; a plan for one day is still the outfit to look at.
                const week = (t.actions ?? []).filter((x) => x.type === 'plan').length > 1;
                return (
                  <div key={k} className="chat-outfit">
                    {k === 0 && !week ? (
                      <OutfitBoard items={items} onPiece={p.onOpen} />
                    ) : (
                      <div className="chat-pieces">
                        {items.map((i) => (
                          <button key={i.id} onClick={() => p.onOpen(i)} aria-label={i.name} title={i.name}>
                            <ItemArt item={i} className="mini" />
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="chat-outfit-meta">
                      <b>{o.title}</b>
                      <span className="actions">
                        <button className="inline-link" onClick={() => p.onTryOn(items)} aria-label={`Style it: ${o.title}`}>
                          Style it
                        </button>
                        {plan?.type === 'plan' && same(ctx.plans?.[plan.day] ?? [], o.itemIds) ? (
                          <span className="planned">
                            <Icon name="check" size={16} /> Planned
                          </span>
                        ) : plan ? (
                          <button className={week ? 'inline-link strong' : 'btn primary small'} aria-label={`Plan: ${o.title}`} onClick={() => act(plan, n)}>
                            {week || plan.type !== 'plan' ? 'Plan' : `Plan ${new Date(`${plan.day}T12:00`).toLocaleDateString('en-US', { weekday: 'short' })}`}
                          </button>
                        ) : (
                          <button className="icon-btn save-look" aria-label={`Save: ${o.title}`} title="Save" onClick={() => p.onSaveOutfit(items, s.score, [o.title, ...s.reasons])}>
                            <Icon name="heart" size={19} />
                          </button>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
              {toPlan(t, ctx.plans).length > 1 && (
                <button className="btn primary plan-all" onClick={() => p.onPlanAll(toPlan(t, ctx.plans))}>
                  {toPlan(t, ctx.plans).length === 2 ? 'Plan both' : `Plan all ${toPlan(t, ctx.plans).length}`}
                </button>
              )}
              {!!t.pieces?.length && <OwnRail ids={t.pieces} lookup={ctx.lookup} onOpen={p.onOpen} />}
              {!!t.picks?.length && <PickRail turn={t} lookup={ctx.lookup} wished={p.wished} onOpen={p.onOpen} onToggleWish={p.onToggleWish} />}
              {t.results && t.results.length > 0 && (
                <div className="ask-results">
                  {t.results.slice(0, 6).map((f) => (
                    <div key={f.id} className="ask-result">
                      <button onClick={() => p.onOpen(f)}>
                        <ItemArt item={f} className="mini" />
                      </button>
                      <b>{f.name}</b>
                      <small>
                        {f.store}
                        {f.price != null && ` · ${price(f)}`}
                      </small>
                      <a className="btn primary small" href={shopLink(f).href} onClick={() => shopClicked(f)} target="_blank" rel="noreferrer noopener sponsored">
                        Shop
                      </a>
                    </div>
                  ))}
                </div>
              )}
              {running === `${n}:search` && <p className="muted tiny">Searching stores…</p>}
              {!!loose(t, ctx.wardrobe).length && (
                <div className="ask-actions">
                  {loose(t, ctx.wardrobe).map((a, k) => (
                    <button key={k} className="pill" disabled={running === `${n}:${a.label}`} onClick={() => act(a, n)}>
                      {running === `${n}:${a.label}` ? 'Working…' : a.label}
                    </button>
                  ))}
                </div>
              )}
              {n === turns.length - 1 && !busy && !!t.followUps?.length && (
                <div className="ask-actions">
                  {t.followUps.slice(0, 2).map((f) => (
                    <button key={f} className="pill" onClick={() => send(f)}>
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ),
        )}
        {busy && live && (
          <div className="bubble them streaming">
            <p>
              {live}
              <span className="caret" aria-hidden="true" />
            </p>
            <button type="button" className="stop-btn" onClick={() => stop.current?.abort()} aria-label="Stop">
              <Icon name="close" size={12} /> Stop
            </button>
          </div>
        )}
        {busy && !live && (
          <div className="thinking-scene" role="status" aria-label="Thinking">
            <OrbStage size={104} mood="thinking" />
            <ThinkingWords />
          </div>
        )}
        <div ref={end} className="ask-end" />
      </div>

      {error && <p role="status" className={`error ask-error ${error === SPARE ? 'calm' : ''}`} onClick={() => setError(undefined)}>{error}</p>}

      <form
        className="ask-composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        {photo && (
          <span className="ask-attached">
            <img src={photo.thumb} alt="Photo to send" />
            <button type="button" onClick={() => setPhoto(undefined)} aria-label="Remove photo">
              <Icon name="close" size={12} />
            </button>
          </span>
        )}
        <FilePick className="ask-cam" accept="image/*" onFiles={pick} title="Add a photo" label="Add a photo">
          <Icon name="camera" size={21} />
        </FilePick>
        <textarea
          ref={input}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send(text);
            }
          }}
          onFocus={() => setAsking(true)}
          onBlur={() => setTimeout(() => setAsking(false), 250)}
          placeholder={listening ? 'Listening…' : photo ? 'Add a question, or send' : 'Ask Hanger'}
          aria-label="Message"
        />
        {SpeechAPI && !text.trim() && !photo ? (
          <button type="button" className={`ask-mic ${listening ? 'on' : ''}`} onClick={listen} aria-label={listening ? 'Stop listening' : 'Speak'} aria-pressed={listening} title={listening ? 'Stop' : 'Speak'}>
            <Icon name="mic" size={21} />
          </button>
        ) : (
          <button className="ask-send" disabled={busy || (!text.trim() && !photo)} aria-label="Send">
            <Icon name="arrowRight" size={20} />
          </button>
        )}
      </form>
    </div>
  );
}

const THINKING = ['Thinking', 'Looking through your closet', 'Putting looks together', 'Checking what goes'];

/** The words beside the thinking orb change every second or so. */
function ThinkingWords() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((k) => (k + 1) % THINKING.length), 1100);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="thinking-words" key={n}>
      {THINKING[n]}
      <span className="dots" aria-hidden>
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}

/** A new answer appears word by word, like it is being written, then settles. */
function RevealText({ text, animate }: { text: string; animate: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const words = useMemo(() => text.split(/(\s+)/), [text]);
  useGSAP(
    () => {
      if (!animate || reducedMotion() || !ref.current) return;
      const spans = ref.current.querySelectorAll('.w');
      const each = Math.min(0.045, 1.8 / Math.max(1, spans.length));
      gsap.from(spans, { opacity: 0, y: 3, filter: 'blur(3px)', duration: 0.32, ease: 'power2.out', stagger: each, clearProps: 'all' });
      const extra = ref.current.parentElement?.querySelectorAll(':scope > :not(p)');
      if (extra?.length) gsap.from(extra, { opacity: 0, y: 8, duration: 0.4, ease: 'power3.out', stagger: 0.08, delay: Math.min(1.9, spans.length * each), clearProps: 'all' });
    },
    { dependencies: [animate, text], scope: ref },
  );
  if (!animate) return <p>{text}</p>;
  return (
    <p ref={ref}>
      {words.map((w, i) => (/^\s+$/.test(w) ? w : <span key={i} className="w">{w}</span>))}
    </p>
  );
}

/** Shop pieces in an answer, hanging the way they do in Shop. Tap one for its store, reasons and outfits. */
/** Pieces of yours, hung up to look at. Tap one to open it. */
function OwnRail({ ids, lookup, onOpen }: { ids: string[]; lookup: (id: string) => Item | undefined; onOpen: (i: Item) => void }) {
  const items = ids.map(lookup).filter((i): i is Item => !!i);
  if (!items.length) return null;
  return (
    <div className="item-grid stage own-rail">
      {onRails(items, 3, (i) => (
        <div key={i.id} className="item-card">
          <button className="card-hit" onClick={() => onOpen(i)} aria-label={`Open ${i.name}`} />
          <StoredArt item={i} />
        </div>
      ))}
    </div>
  );
}

function PickRail({ turn, lookup, wished, onOpen, onToggleWish }: { turn: AssistantTurn; lookup: (id: string) => Item | undefined; wished: Set<string>; onOpen: (i: Item) => void; onToggleWish: (i: Item) => void }) {
  const picks = turn.picks!.map((pk) => ({ item: lookup(pk.itemId), reason: pk.reason })).filter((x): x is { item: Item; reason: string } => !!x.item);
  if (!picks.length) return null;
  const why = new Map(picks.map((x) => [x.item.id, /\d+ new outfits?/.exec(x.reason)?.[0] ?? (x.reason.length <= 60 ? x.reason : undefined)]));
  return (
    <div className="item-grid shop stage chat-rail">
      {onRails(picks.map((x) => x.item), 2, (i) => (
        <div key={i.id} className="item-card shop-card">
          <button className="card-hit" onClick={() => onOpen(i)} aria-label={`Open ${i.name}`} />
          <button className={`heart-btn ${wished.has(i.id) ? 'on' : ''}`} onClick={() => onToggleWish(i)} aria-label={wished.has(i.id) ? `Remove ${i.name} from wishlist` : `Add ${i.name} to wishlist`} aria-pressed={wished.has(i.id)}>
            <Icon name="heart" size={17} filled={wished.has(i.id)} />
          </button>
          <StoredArt item={i} />
          <span className="name">{i.name}</span>
          <span className="sub">{i.price != null ? `${i.id.startsWith('shop-') ? '~' : ''}${price(i)}` : i.store}</span>
          {why.get(i.id) && <span className="sub adds">{why.get(i.id)}</span>}
        </div>
      ))}
    </div>
  );
}
