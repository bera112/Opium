import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Item } from '../types';
import { askAssistant, localAnswer, type AssistantAction, type AssistantContext, type AssistantTurn } from '../lib/assistant';
import { NotConfigured } from '../lib/ai';
import { scoreOutfit, sortBySlot } from '../lib/outfits';
import { processPhoto } from '../lib/image';
import { price } from '../lib/money';
import { shopClicked, shopLink } from '../lib/buy';
import { ItemArt } from '../components/GarmentArt';
import { FilePick } from '../components/FilePick';
import { Icon } from '../components/Icon';
import { ChatDrawer } from '../components/ChatDrawer';
import { chatTitle, type ChatThread } from '../lib/store';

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
  /** Today's outfit, shown above the suggestions. */
  today?: ReactNode;
  /** Earlier conversations, newest first. */
  chats: ChatThread[];
  onNewChat: () => void;
  onOpenChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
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
  const [drawer, setDrawer] = useState(false);
  const closeDrawer = useCallback(() => setDrawer(false), []);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (turns.length || busy) void end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    else window.scrollTo({ top: 0 });
  }, [turns.length, busy]);

  const favourite = useMemo(() => [...ctx.wardrobe].sort((a, b) => (b.worn ?? 0) - (a.worn ?? 0))[0], [ctx.wardrobe]);

  const starters = [
    'Plan my week',
    'What should I buy next?',
    ...(favourite ? [`New ways to wear my ${favourite.name.toLowerCase()}`] : []),
    'Pack for a weekend away',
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
      <div className="ask-head">
        <button className="icon-btn" onClick={() => setDrawer(true)} aria-label="Chats" aria-expanded={drawer} title="Chats">
          <Icon name="menu" size={20} />
        </button>
        <h1>Ask</h1>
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
          p.onOpenChat(id);
          setError(undefined);
          setDrawer(false);
        }}
        onDelete={p.onDeleteChat}
        onNew={() => {
          p.onNewChat();
          setError(undefined);
          setDrawer(false);
          setTimeout(() => input.current?.focus(), 300);
        }}
      />

      {empty && (
        <section className="ask-home">
          {p.today}

          <div className="ask-examples">
            <h2>Try an example</h2>
            <ul className="ask-suggest">
              {starters.map((q) => (
                <li key={q}>
                  <button onClick={() => send(q)}>
                    <span>{q}</span>
                    <Icon name="arrowRight" size={18} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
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
                          Style it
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
                    <button key={k} className="pill" disabled={running === `${n}:${a.label}`} onClick={() => act(a, n)}>
                      {running === `${n}:${a.label}` ? 'Working…' : a.label}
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
        <FilePick className="ask-cam" accept="image/*" onFiles={pick} title="Add a photo" label="Add a photo">
          <Icon name="plus" size={22} />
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
          placeholder={photo ? 'Ask about this photo' : 'Ask Hanger'}
          aria-label="Message"
        />
        <button className="ask-send" disabled={busy || (!text.trim() && !photo)} aria-label="Send">
          <Icon name="arrowRight" size={20} />
        </button>
      </form>
    </div>
  );
}
