import { useEffect, useRef, useState } from 'react';
import type { Item } from '../types';
import { askChat, NotConfigured, type ChatTurn } from '../lib/ai';
import { scoreOutfit, sortBySlot } from '../lib/outfits';
import { price } from '../lib/money';
import { ItemArt } from './GarmentArt';
import { Icon } from './Icon';

interface Props {
  wardrobe: Item[];
  catalog: Item[];
  styleName?: string;
  available: boolean;
  lookup: (id: string) => Item | undefined;
  wished: Set<string>;
  onOpen: (item: Item) => void;
  onTryOn: (items: Item[]) => void;
  onSaveOutfit: (items: Item[], score: number, reasons: string[]) => void;
  onToggleWish: (item: Item) => void;
}

const STARTERS = ['What should I wear to a wedding in May?', 'Give me three outfits for the office', 'What one piece would add the most to my wardrobe?', 'How do I wear my most colorful piece?'];

export function StylistChat(p: Props) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Block body on purpose: scrollIntoView returns a Promise in newer browsers, and React would treat it as a cleanup.
    void end.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [turns, busy]);

  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const history: ChatTurn[] = [...turns, { role: 'user', content: question }];
    setTurns(history);
    setText('');
    setBusy(true);
    setError(undefined);
    try {
      const answer = await askChat({ wardrobe: p.wardrobe, catalog: p.catalog, styleName: p.styleName, history });
      setTurns([...history, answer]);
    } catch (e) {
      setError(e instanceof NotConfigured ? 'The stylist isn’t connected here yet.' : (e as Error).message);
      setTurns(turns); // drop the unanswered question
      setText(question);
    } finally {
      setBusy(false);
    }
  }

  if (!p.available) return null;

  return (
    <section className="chat">
      <div className="chat-head">
        <h3>Ask the stylist</h3>
        {turns.length > 0 && (
          <button className="link small" onClick={() => setTurns([])}>
            New conversation
          </button>
        )}
      </div>

      {turns.length === 0 && (
        <div className="chat-starters">
          {STARTERS.map((s) => (
            <button key={s} className="chip" onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="chat-log">
        {turns.map((t, n) =>
          t.role === 'user' ? (
            <p key={n} className="bubble me">
              {t.content}
            </p>
          ) : (
            <div key={n} className="bubble them">
              <p>{t.content}</p>
              {t.outfits?.map((o, k) => {
                const items = sortBySlot(o.itemIds.map(p.lookup).filter((i): i is Item => !!i));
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
                const item = p.lookup(pk.itemId);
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
                    <button className="btn ghost small icon-only" onClick={() => p.onToggleWish(item)} aria-label="Wishlist">
                      <Icon name="heart" size={15} filled={p.wished.has(item.id)} />
                    </button>
                  </div>
                );
              })}
            </div>
          ),
        )}
        {busy && <p className="bubble them thinking">Thinking…</p>}
        <div ref={end} />
      </div>

      {error && <p className="error">{error}</p>}
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Ask about your clothes…" aria-label="Ask the stylist" />
        <button className="btn primary" disabled={busy || !text.trim()}>
          Ask
        </button>
      </form>
    </section>
  );
}
