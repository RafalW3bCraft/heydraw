'use client';

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import Link from 'next/link';
import type { Draw } from '@/lib/draw-types';

type View = 'Explore' | 'My entries' | 'Winners';
type Category = 'All draws' | Draw['category'];

const categories: Category[] = ['All draws', 'Tech', 'Lifestyle', 'Home'];
const views: View[] = ['Explore', 'My entries', 'Winners'];

function Icon({
  name,
  size = 20,
}: {
  name: string;
  size?: number;
}) {
  const paths: Record<string, ReactNode> = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /></>,
    ticket: <><path d="M3 8a2 2 0 0 0 0 4v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4a2 2 0 0 0 0-4V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z" /><path d="M13 5v2m0 4v2m0 4v2" /></>,
    trophy: <><path d="M8 21h8m-4-4v4" /><path d="M7 4h10v5a5 5 0 0 1-10 0z" /><path d="M7 7H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4 4" /></>,
    bell: <><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" /><path d="M10 21h4" /></>,
    arrow: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z" /><path d="m19 14 1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2L19 14Z" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    heart: <><path d="M20.8 8.8c0 5.5-8.8 10.2-8.8 10.2S3.2 14.3 3.2 8.8A4.8 4.8 0 0 1 12 6.1a4.8 4.8 0 0 1 8.8 2.7Z" /></>,
  };

  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}

function money(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

function readJoinedDraws() {
  const stored = window.localStorage.getItem('drawai-joined-draws');
  if (!stored) return [];
  const parsed: unknown = JSON.parse(stored);
  if (!Array.isArray(parsed)) {
    throw new Error('Saved draw history has an unexpected format.');
  }
  return parsed.map((id: unknown) => {
    if (typeof id !== 'string') throw new Error('Saved draw history has an unexpected format.');
    return id;
  });
}

function DrawCard({
  draw,
  onJoin,
  onFavorite,
  favorite,
  joined,
}: {
  draw: Draw;
  onJoin: (draw: Draw) => void;
  onFavorite: (id: string) => void;
  favorite: boolean;
  joined: boolean;
}) {
  const progress = Math.min(100, Math.round((draw.entries / draw.capacity) * 100));
  const complete = draw.status === 'completed';

  return (
    <article className="draw-card">
      <div
        className="draw-card__image"
        role="img"
        aria-label={draw.product}
        style={{ backgroundImage: `linear-gradient(180deg, transparent 48%, rgba(15, 22, 20, .22)), url("${draw.image}")` }}
      >
        <span className="category-pill">{draw.category}</span>
        <button
          aria-label={favorite ? `Remove ${draw.product} from favorites` : `Save ${draw.product}`}
          className={`favorite-button${favorite ? ' is-favorite' : ''}`}
          onClick={() => onFavorite(draw.id)}
          type="button"
        >
          <Icon name="heart" size={18} />
        </button>
        {complete && <span className="winner-tag"><Icon name="trophy" size={14} /> Draw complete</span>}
      </div>
      <div className="draw-card__body">
        <div className="draw-card__heading">
          <div>
            <p className="product-kicker">{draw.subtitle}</p>
            <h3>{draw.product}</h3>
          </div>
          <span className="product-value">{money(draw.value)}</span>
        </div>
        <div className="progress-copy">
          <span>{complete ? 'Draw filled' : 'Spots filled'}</span>
          <span><strong>{draw.entries}</strong> / {draw.capacity}</span>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label={`${draw.product} draw capacity`}
          aria-valuenow={draw.entries}
          aria-valuemin={0}
          aria-valuemax={draw.capacity}
        >
          <span style={{ width: `${progress}%` }} />
        </div>
        {complete ? (
          <div className="card-winner">
            <span className="winner-avatar">{draw.winner?.slice(0, 1) ?? 'W'}</span>
            <span><small>Lucky winner</small><strong>{draw.winner}</strong></span>
            <Icon name="check" size={18} />
          </div>
        ) : (
          <>
            <div className="card-meta"><Icon name="trophy" size={15} /> One winner when full</div>
            <button
              className={`join-button${joined ? ' join-button--joined' : ''}`}
              disabled={joined}
              onClick={() => onJoin(draw)}
              type="button"
            >
              {joined ? <><Icon name="check" size={17} /> You&apos;re in</> : <>Join this draw <Icon name="arrow" size={17} /></>}
            </button>
          </>
        )}
      </div>
    </article>
  );
}

export default function DrawDashboard() {
  const [draws, setDraws] = useState<Draw[]>([]);
  const [joinedDraws, setJoinedDraws] = useState<string[]>([]);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [view, setView] = useState<View>('Explore');
  const [category, setCategory] = useState<Category>('All draws');
  const [mostFilledFirst, setMostFilledFirst] = useState(true);
  const [search, setSearch] = useState('');
  const [activeDraw, setActiveDraw] = useState<Draw | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      setJoinedDraws(readJoinedDraws());
      setDisplayName(window.localStorage.getItem('drawai-display-name') ?? '');
    } catch {
      setNotice('Saved browser activity could not be restored. You can still browse and join draws.');
    }
    void refreshDraws();
  }, []);

  async function refreshDraws() {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/draws', { cache: 'no-store' });
      if (!response.ok) throw new Error('We couldn’t load the draws. Please try again.');
      const result: { draws: Draw[] } = await response.json();
      setDraws(result.draws);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong while loading draws.');
    } finally {
      setLoading(false);
    }
  }

  const openDraws = draws.filter((draw) => draw.status === 'open');
  const visibleDraws = useMemo(() => {
    let results = draws;
    if (view === 'Explore') results = results.filter((draw) => draw.status === 'open');
    if (view === 'My entries') results = results.filter((draw) => joinedDraws.includes(draw.id));
    if (view === 'Winners') results = results.filter((draw) => draw.status === 'completed');
    if (category !== 'All draws') results = results.filter((draw) => draw.category === category);
    if (search.trim()) {
      const query = search.trim().toLowerCase();
      results = results.filter((draw) => `${draw.product} ${draw.subtitle} ${draw.category}`.toLowerCase().includes(query));
    }
    return [...results].sort((a, b) => {
      const byFill = b.entries / b.capacity - a.entries / a.capacity;
      return mostFilledFirst ? byFill : -byFill;
    });
  }, [category, draws, joinedDraws, mostFilledFirst, search, view]);

  function toggleFavorite(id: string) {
    setFavorites((current) =>
      current.includes(id) ? current.filter((favorite) => favorite !== id) : [...current, id],
    );
  }

  function showJoin(draw: Draw) {
    setActiveDraw(draw);
    setError('');
    setNotice('');
    setNameInput(displayName);
  }

  async function joinActiveDraw(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeDraw) return;

    setSubmitting(true);
    setError('');
    try {
      const response = await fetch(`/api/draws/${encodeURIComponent(activeDraw.id)}/entries`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: nameInput }),
      });
      const result: { draw?: Draw; error?: string } = await response.json();
      if (!response.ok || !result.draw) throw new Error(result.error ?? 'We couldn’t join this draw.');

      const nextJoined = [...new Set([...joinedDraws, result.draw.id])];
      setJoinedDraws(nextJoined);
      setDraws((current) => current.map((draw) => draw.id === result.draw?.id ? result.draw : draw));
      setDisplayName(nameInput.trim());
      window.localStorage.setItem('drawai-display-name', nameInput.trim());
      window.localStorage.setItem('drawai-joined-draws', JSON.stringify(nextJoined));
      setActiveDraw(null);
      setNotice(result.draw.status === 'completed'
        ? `The draw is full. ${result.draw.winner} is the lucky winner!`
        : 'You’re in! Your free entry has been confirmed.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  const pageTitle = view === 'Explore' ? 'Find your next favorite' : view === 'My entries' ? 'Your draws' : 'The lucky ones';

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" href="/" aria-label="DrawAI home">
          <span className="brand-mark"><Icon name="spark" size={21} /></span>
          <span>draw<span>ai</span><sup>®</sup></span>
        </Link>
        <div className="sidebar-caption">YOUR SPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {views.map((item) => {
            const icon = item === 'Explore' ? 'grid' : item === 'My entries' ? 'ticket' : 'trophy';
            return (
              <button
                className={`nav-item${view === item ? ' is-active' : ''}`}
                key={item}
                onClick={() => { setView(item); setCategory('All draws'); }}
                type="button"
              >
                <Icon name={icon} size={19} />
                <span>{item}</span>
                {item === 'My entries' && joinedDraws.length > 0 && <span className="nav-count">{joinedDraws.length}</span>}
              </button>
            );
          })}
        </nav>
        <div className="sidebar-divider" />
        <div className="sidebar-caption">THE GOOD STUFF</div>
        <div className="sidebar-note">
          <span className="note-icon"><Icon name="spark" size={16} /></span>
          <p>Every draw is free to enter. One spot, one chance.</p>
        </div>
        <div className="sidebar-bottom">
          <div className="avatar">D</div>
          <div className="profile-copy"><strong>{displayName || 'Your profile'}</strong><span>DrawAI member</span></div>
          <span className="online-dot" aria-label="Online" />
        </div>
      </aside>

      <main className="main-panel">
        <header className="topbar">
          <div className="breadcrumb"><span>Discover</span><span className="crumb-slash">/</span><strong>{view}</strong></div>
          <div className="topbar-actions">
            <label className="search-box">
              <Icon name="search" size={18} />
              <input aria-label="Search products" placeholder="Search anything..." value={search} onChange={(event) => setSearch(event.target.value)} />
              <kbd>⌘ K</kbd>
            </label>
            <span className="topbar-divider" />
            <button className="icon-button notification-button" aria-label="Notifications" type="button" onClick={() => setNotice('You’re all caught up. Check back for new draws!')}><Icon name="bell" size={19} /><i /></button>
            <div className="top-avatar" aria-label={displayName || 'Guest'}>{displayName ? displayName.slice(0, 1).toUpperCase() : 'G'}</div>
          </div>
        </header>

        <div className="dashboard-content">
          {notice && <div className="notice-banner" role="status"><Icon name="check" size={18} />{notice}<button type="button" aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="close" size={17} /></button></div>}
          <section className="welcome-row">
            <div>
              <p className="eyebrow"><span className="eyebrow-dot" /> THE GOOD STUFF, CLOSER</p>
              <h1>{pageTitle}<span className="title-period">.</span></h1>
              <p className="welcome-subtitle">A little luck goes a long way. Find something you love and join for free.</p>
            </div>
            <div className="welcome-stat"><span className="stat-icon"><Icon name="spark" size={17} /></span><span><strong>{openDraws.length}</strong><small>live draws</small></span></div>
          </section>

          {view === 'Explore' && (
            <section className="hero-banner">
              <div className="hero-copy">
                <span className="hero-label"><span /> THIS WEEK&apos;S SPOTLIGHT</span>
                <h2>Big things.<br />No big spend.</h2>
                <p>That brand-new iPhone could be yours. And joining? That part&apos;s on us.</p>
                <button type="button" className="hero-cta" onClick={() => {
                  const featured = draws.find((draw) => draw.id === 'iphone-16-pro');
                  if (featured) showJoin(featured);
                }}>Get in on the draw <Icon name="arrow" size={17} /></button>
              </div>
              <div className="hero-art" role="img" aria-label="Featured iPhone draw">
                <div className="hero-orbit hero-orbit--one" />
                <div className="hero-orbit hero-orbit--two" />
                <span className="hero-sparkle hero-sparkle--one">✳</span>
                <span className="hero-sparkle hero-sparkle--two">✦</span>
                <div className="hero-product-image" />
                <span className="hero-value">WORTH $999</span>
              </div>
              <span className="hero-index">01 <span>/ 04</span></span>
            </section>
          )}

          <section className="catalog-section">
            <div className="section-heading">
              <div><p className="eyebrow eyebrow--muted">{view === 'Winners' ? 'THE MOMENTS THAT MATTER' : view === 'My entries' ? 'YOU’RE IN THE RUNNING' : 'HANDPICKED FOR YOU'}</p><h2>{view === 'Winners' ? 'Meet our winners' : view === 'My entries' ? 'You’re in the running' : 'Open for a little luck'}</h2></div>
              <span className="results-count">{visibleDraws.length} {visibleDraws.length === 1 ? 'draw' : 'draws'}</span>
            </div>
            <div className="filter-row">
              <div className="category-tabs" role="group" aria-label="Filter by category">
                {categories.map((item) => (
                  <button type="button" key={item} onClick={() => setCategory(item)} className={`category-tab${category === item ? ' is-selected' : ''}`}>{item}</button>
                ))}
              </div>
              <button className="sort-control" type="button" onClick={() => setMostFilledFirst((current) => !current)}>Sort: <strong>{mostFilledFirst ? 'Most filled' : 'Least filled'}</strong><span className="sort-chevron">⌄</span></button>
            </div>

            {error && !activeDraw && <div className="inline-error" role="alert">{error}<button type="button" onClick={() => void refreshDraws()}>Try again</button></div>}
            {loading ? (
              <div className="loading-state"><span className="loading-spinner" />Finding the good stuff...</div>
            ) : visibleDraws.length > 0 ? (
              <div className="draw-grid">
                {visibleDraws.map((draw) => (
                  <DrawCard
                    key={draw.id}
                    draw={draw}
                    onJoin={showJoin}
                    onFavorite={toggleFavorite}
                    favorite={favorites.includes(draw.id)}
                    joined={joinedDraws.includes(draw.id)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-state"><span className="empty-icon"><Icon name={view === 'Winners' ? 'trophy' : 'ticket'} size={24} /></span><h3>{view === 'My entries' ? 'Your first draw is waiting' : 'Nothing here just yet'}</h3><p>{view === 'My entries' ? 'Find something you love and join for free. We’ll keep your entries together here.' : 'Try another category or check back soon for new draws.'}</p>{view === 'My entries' && <button type="button" className="empty-cta" onClick={() => setView('Explore')}>Explore draws <Icon name="arrow" size={16} /></button>}</div>
            )}
          </section>

          <div className="trust-strip"><span><Icon name="check" size={16} /> Always free to enter</span><span><Icon name="check" size={16} /> One entry per person</span><span><Icon name="check" size={16} /> Winners picked at capacity</span></div>
          <footer className="page-footer"><span>© 2026 DrawAI. A little luck, a lot of good.</span><span>Demo mode · Sample activity</span></footer>
        </div>
      </main>

      {activeDraw && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setActiveDraw(null); }}>
          <section aria-labelledby="join-title" aria-modal="true" className="join-modal" role="dialog">
            <button className="modal-close" type="button" aria-label="Close dialog" onClick={() => setActiveDraw(null)}><Icon name="close" size={19} /></button>
            <div className="modal-art" style={{ backgroundImage: `url("${activeDraw.image}")` }} />
            <p className="eyebrow"><span className="eyebrow-dot" /> YOUR FREE ENTRY</p>
            <h2 id="join-title">One step closer.</h2>
            <p className="modal-description">Join the {activeDraw.product} draw. It costs nothing, and every person gets one entry.</p>
            <form onSubmit={joinActiveDraw}>
              <label className="name-label" htmlFor="display-name">Your display name</label>
              <input id="display-name" autoComplete="name" maxLength={40} minLength={2} onChange={(event) => setNameInput(event.target.value)} placeholder="e.g. Alex Morgan" required value={nameInput} />
              {error && <p className="form-error" role="alert">{error}</p>}
              <p className="free-entry-note"><Icon name="check" size={15} /> Free entry · No purchase needed</p>
              <button className="modal-submit" disabled={submitting} type="submit">{submitting ? 'Joining...' : 'Join this draw'} {!submitting && <Icon name="arrow" size={17} />}</button>
            </form>
            <p className="modal-footnote">Demo experience. Display names are not verified accounts.</p>
          </section>
        </div>
      )}
    </div>
  );
}
