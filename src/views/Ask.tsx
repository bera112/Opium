import { useEffect, useMemo, useRef, useState } from 'react';
import type { Item } from '../types';
import { askAssistant, localAnswer, shopPicks, type AssistantAction, type AssistantContext, type AssistantTurn } from '../lib/assistant';
import { NotConfigured } from '../lib/ai';
import { currentSeason, generateOutfits, scoreOutfit, sortBySlot } from '../lib/outfits';
import { processPhoto } from '../lib/image';
import { price } from '../lib/money';
import { shopClicked, shopLink } from '../lib/buy';
import { ItemArt } from '../components/GarmentArt';
import { FilePick } from '../components/FilePick';
import { Icon } from '../components/Icon';

interface Props {
  ctx: AssistantContext;
  turns: AssistantTurn[];
  setTurns: (t: AssistantTurn[]) => void;
  /** Claude is reachable (artifact sampling or the server). */
  ai: boolean;
  wished: Set<string>;
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  onSaveOutfit: (items: Item[], score: number, reasons: string[]) => void;
  onToggleWish: (item: Item) => void;
  /** Runs a button the assistant offered. Store searches resolve to results shown in the chat. */
  onAction: (a: AssistantAction, photo?: string) => Promise<Item[] | void>;
}

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Up late?' : h < 12 ? 'Good morning.' : h < 18 ? 'Good afternoon.' : 'Good evening.';
}

export function Ask(p: Props) {
  const { ctx, turns } = p;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [photo, setPhoto] = useState<{ full: string; thumb: string }>();
  /** The last photo sent, kept in memory so "Add to my closet" can use it. */
  const lastPhoto = useRef<string>();
  const [running, setRunning] = useState<string>();
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (turns.length || busy) void end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    else window.scrollTo({ top: 0 });
  }, [turns.length, busy]);

  const today = useMemo(() => generateOutfits(ctx.wardrobe.filter((i) => !i.away), { season: currentSeason(), limit: 1, seed: new Date().getDate() })[0], [ctx.wardrobe]);
  const forYou = useMemo(() => shopPicks(ctx, 6), [ctx]);
  const favourite = useMemo(() => [...ctx.wardrobe].sort((a, b) => (b.worn ?? 0) - (a.worn ?? 0))[0], [ctx.wardrobe]);

  const starters = [
    { icon: 'sparkle' as const, q: 'What should I wear today?' },
    { icon: 'calendar' as const, q: 'Plan my outfits for the week' },
    { icon: 'bag' as const, q: 'What should I buy next?' },
    ...(favourite ? [{ icon: 'layers' as const, q: `New ways to wear my ${favourite.name.toLowerCase()}` }] : []),
    { icon: 'heart' as const, q: 'Dress me for a dinner date' },
    { icon: 'book' as const, q: 'Pack for a weekend away' },
  ];

  async function send(q: string) {
    const question = q.trim() || (photo ? 'What do you think of this? How would I wear it?' : '');
    if (!question || busy) return;
    const shot = photo;
    const mine: AssistantTurn = { role: 'user', content: question, image: shot?.thumb, at: Date.now() };
    const history = [...turns, mine];
    p.setTurns(history);
    setText('');
    setPhoto(undefined);
    if (shot) lastPhoto.current = shot.full;
    setBusy(true);
    setError(undefined);
    let answer: AssistantTurn;
    try {
      answer = p.ai ? await askAssistant(ctx, history, shot?.full) : localAnswer(question, ctx, shot?.full);
    } catch (e) {
      if (e instanceof NotConfigured) answer = localAnswer(question, ctx, shot?.full);
      else {
        setError((e as Error).message);
        p.setTurns(turns);
        setText(question);
        setBusy(false);
        return;
      }
    }
    let done = [...history, answer];
    p.setTurns(done);
    setBusy(false);
    // A store search the assistant asked for runs straight away: it only reads.
    const search = answer.actions?.find((a) => a.type === 'search');
    if (search && ctx.canSearch) {
      setRunning(`${done.length - 1}:search`);
      try {
        const results = await p.onAction(search, lastPhoto.current);
        if (results?.length) {
          done = done.map((t, n) => (n === done.length - 1 ? { ...t, results, actions: t.actions?.filter((a) => a !== search) } : t));
          p.setTurns(done);
        }
      } finally {
        setRunning(undefined);
      }
    }
  }

  async function act(a: AssistantAction, turnIndex: number) {
    const key = `${turnIndex}:${a.label}`;
    setRunning(key);
    try {
      const results = await p.onAction(a, lastPhoto.current);
      if (results?.length) p.setTurns(turns.map((t, n) => (n === turnIndex ? { ...t, results } : t)));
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
      setPhoto({ full: full.dataUrl, thumb: thumb.dataUrl });
      input.current?.focus();
    } catch {
      setError('That photo couldn’t be opened. Try another one.');
    }
  }

  const resolve = (ids: string[]) => sortBySlot(ids.map(ctx.lookup).filter((i): i is Item => !!i));
  const empty = turns.length === 0;

  return (
    <div className={`ask ${empty ? 'is-empty' : ''}`}>
      {empty && (
        <section className="ask-home">
          <div className="ask-hello">
            <span className="ask-orb" aria-hidden>
              <Icon name="sparkle" size={22} />
            </span>
            <h1>{greeting()}</h1>
            <p>I’m your stylist. I know every piece in your closet{ctx.wardrobe.length ? ` (${ctx.wardrobe.length} of them)` : ''}. Ask me anything, or send a photo.</p>
          </div>

          <div className="ask-starters">
            {starters.map((s) => (
              <button key={s.q} className="ask-starter" onClick={() => send(s.q)}>
                <Icon name={s.icon} size={17} />
                <span>{s.q}</span>
              </button>
            ))}
          </div>

          <button className="link small ask-style-link" onClick={() => p.onAction({ type: 'go', label: 'Your style', to: 'style' })}>
            See what I’ve learned about your style <Icon name="arrowRight" size={14} />
          </button>

          {today && (
            <div className="ask-card today-pick">
              <div className="ask-card-head">
                <b>Today’s look</b>
                <span className="muted tiny">{Math.round(today.score * 100)} match · {today.reasons[0]}</span>
              </div>
              <div className="ask-strip">
                {sortBySlot(today.items).map((i) => (
                  <button key={i.id} onClick={() => p.onOpen(i)} title={i.name}>
                    <ItemArt item={i} className="mini" />
                  </button>
                ))}
              </div>
              <div className="actions">
                <button className="btn primary small" onClick={() => p.onTryOn(today.items)}>
                  Try it on
                </button>
                <button className="btn ghost small" onClick={() => send('Give me a different outfit for today')}>
                  Something else
                </button>
              </div>
            </div>
          )}

          {forYou.length > 0 && (
            <div className="ask-card">
              <div className="ask-card-head">
                <b>Picked for you</b>
                <span className="muted tiny">Learned from what you wear, save and skip</span>
              </div>
              <div className="ask-picks">
                {forYou.map((r) => (
                  <button key={r.item.id} className="ask-pick" onClick={() => p.onOpen(r.item)}>
                    <ItemArt item={r.item} className="mini" />
                    <b>{r.item.name}</b>
                    <small>{r.reasons[0]}</small>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {!empty && (
        <div className="ask-top">
          <span className="muted tiny">{p.ai ? 'AI stylist' : 'On-device stylist'}</span>
          <button className="link small" onClick={() => p.setTurns([])}>
            New chat
          </button>
        </div>
      )}

      <div className="ask-log" aria-live="polite">
        {turns.map((t, n) =>
          t.role === 'user' ? (
            <div key={n} className="bubble me">
              {t.image && <img src={t.image} alt="Your photo" />}
              <p>{t.content}</p>
            </div>
          ) : (
            <div key={n} className="bubble them">
              <p>{t.content}</p>
              {t.outfits?.map((o, k) => {
                const items = resolve(o.itemIds);
                const s = scoreOutfit(items);
                return (
                  <div key={k} className="chat-outfit">
                    <div className="chat-pieces">
                      {items.map((i) => (
                        <button key={i.id} onClick={() => p.onOpen(i)} title={i.name}>
                          <ItemArt item={i} className="mini" />
                        </button>
                      ))}
                    </div>
                    <div className="chat-outfit-meta">
                      <b>{o.title}</b>
                      <span className="actions">
                        <button className="btn ghost small" onClick={() => p.onTryOn(items)}>
                          Try on
                        </button>
                        <button className="btn ghost small" onClick={() => p.onSaveOutfit(items, s.score, [o.title, ...s.reasons])}>
                          Save
                        </button>
                      </span>
                    </div>
                  </div>
                );
              })}
              {t.picks?.map((pk) => {
                const item = ctx.lookup(pk.itemId);
                if (!item) return null;
                return (
                  <div key={pk.itemId} className="chat-pick">
                    <button onClick={() => p.onOpen(item)}>
                      <ItemArt item={item} className="mini" />
                    </button>
                    <span>
                      <b>
                        {item.name}
                        {item.price != null && ` · ${item.id.startsWith('shop-') ? '~' : ''}${price(item)}`}
                      </b>
                      <small>{pk.reason}</small>
                    </span>
                    <a className="btn ghost small" href={shopLink(item).href} onClick={() => shopClicked(item)} target="_blank" rel="noreferrer noopener sponsored">
                      Shop
                    </a>
                    <button className="btn ghost small icon-only" onClick={() => p.onToggleWish(item)} aria-label={p.wished.has(item.id) ? 'Remove from wishlist' : 'Save to wishlist'}>
                      <Icon name="heart" size={15} filled={p.wished.has(item.id)} />
                    </button>
                  </div>
                );
              })}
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
              {!!t.actions?.length && (
                <div className="ask-actions">
                  {t.actions.map((a, k) => (
                    <button key={k} className={`btn small ${k === 0 ? 'primary' : 'ghost'}`} disabled={running === `${n}:${a.label}`} onClick={() => act(a, n)}>
                      {running === `${n}:${a.label}` ? 'Working…' : a.label}
                    </button>
                  ))}
                </div>
              )}
              {n === turns.length - 1 && !!t.followUps?.length && (
                <div className="ask-follow">
                  {t.followUps.map((f) => (
                    <button key={f} className="chip" onClick={() => send(f)}>
                      {f}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ),
        )}
        {busy && (
          <p className="bubble them thinking" aria-label="Thinking">
            <i />
            <i />
            <i />
          </p>
        )}
        <div ref={end} />
      </div>

      {error && <p className="error ask-error">{error}</p>}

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
        <FilePick className="ask-cam" accept="image/*" onFiles={pick} title="Send a photo" label="Send a photo">
          <Icon name="camera" size={20} />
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
          placeholder={photo ? 'Ask about this photo…' : 'Ask your stylist…'}
          aria-label="Message your stylist"
        />
        <button className="ask-send" disabled={busy || (!text.trim() && !photo)} aria-label="Send">
          <Icon name="arrowRight" size={20} />
        </button>
      </form>
    </div>
  );
}
