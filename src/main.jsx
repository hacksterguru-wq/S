import React, { useEffect, useState, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import { Analytics } from '@vercel/analytics/react';
import './styles.css';

function App() {
  // Auto-discover album media in `src/media/` and song posters in `src/song-posters/`.
  // Use Vite's glob with eager option for compatibility.
  const modules = import.meta.glob('./media/**/*.{png,jpg,jpeg,webp,mp4}', { eager: true });
  const artworkModules = import.meta.glob('./song-posters/**/*.{png,jpg,jpeg,webp,gif,svg}', { eager: true });
  const audioModules = import.meta.glob('./audio/*.{mp3,m4a,wav,ogg,webm}', { eager: true });
  const getFileStem = path => (path.split('/').pop() || path).replace(/\.[^.]+$/, '');
  const normalizeKey = value => value.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const getTitleCandidates = value => {
    const base = getFileStem(value).replace(/[\[(].*?[\])]/g, ' ').replace(/[_-]+/g, ' ');
    const beforeArtist = base.split(/\s+-\s+/)[0];
    const beforeNoise = beforeArtist.replace(/\b(320\s*kbps|official|video|audio|lyrics|remix|feat\.?|ft\.?|version|mix|track)\b.*$/i, '');

    return [base, beforeArtist, beforeNoise]
      .map(candidate => candidate.trim())
      .filter(Boolean)
      .map(candidate => normalizeKey(candidate));
  };
  const editDistance = (left, right) => {
    const previousRow = Array.from({ length: right.length + 1 }, (_, index) => index);

    for (let rowIndex = 1; rowIndex <= left.length; rowIndex += 1) {
      const currentRow = [rowIndex];

      for (let columnIndex = 1; columnIndex <= right.length; columnIndex += 1) {
        const insertionCost = currentRow[columnIndex - 1] + 1;
        const deletionCost = previousRow[columnIndex] + 1;
        const substitutionCost = previousRow[columnIndex - 1] + (left[rowIndex - 1] === right[columnIndex - 1] ? 0 : 1);
        currentRow[columnIndex] = Math.min(insertionCost, deletionCost, substitutionCost);
      }

      previousRow.splice(0, previousRow.length, ...currentRow);
    }

    return previousRow[right.length];
  };
  const artworkByStem = new Map(
    Object.keys(artworkModules).map(path => {
      const mod = artworkModules[path];
      return [normalizeKey(getFileStem(path)), mod.default || mod];
    }),
  );
  const findBestArtwork = candidates => {
    for (const candidate of candidates) {
      const exactMatch = artworkByStem.get(candidate);
      if (exactMatch) {
        return exactMatch;
      }
    }

    const artworkEntries = Object.keys(artworkModules).map(path => ({
      key: normalizeKey(getFileStem(path)),
      src: artworkModules[path].default || artworkModules[path],
    }));

    let bestMatch = null;
    let bestScore = 0;

    for (const candidate of candidates) {
      for (const artwork of artworkEntries) {
        const substringMatch = artwork.key.includes(candidate) || candidate.includes(artwork.key);
        const distance = editDistance(candidate, artwork.key);
        const score = substringMatch ? 1 : 1 - distance / Math.max(candidate.length, artwork.key.length, 1);

        if (score > bestScore) {
          bestScore = score;
          bestMatch = artwork.src;
        }
      }
    }

    return bestScore >= 0.45 ? bestMatch : null;
  };
  const sideItems = Object.keys(modules)
    .filter(k => normalizeKey(getFileStem(k)) !== 'note')
    .map(k => {
      const mod = modules[k];
      const src = mod.default || mod;
      const isVideo = k.endsWith('.mp4');
      return { type: isVideo ? 'video' : 'image', src };
    });
  const favoriteSongs = Object.keys(audioModules).map(k => {
    const mod = audioModules[k];
    const src = mod.default || mod;
    const fileName = k.split('/').pop() || src.split('/').pop() || 'Favorite song';
    const title = fileName.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ');
    const artSrc = findBestArtwork(getTitleCandidates(fileName)) || null;
    return { src, title, artSrc };
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const [stackIndex, setStackIndex] = useState(0);
  const [stackStep, setStackStep] = useState(0);
  const [isAlbumOpen, setIsAlbumOpen] = useState(false);
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isViewsOpen, setIsViewsOpen] = useState(false);
  const [isViewsPasswordOpen, setIsViewsPasswordOpen] = useState(false);
  const [isViewRevealed, setIsViewRevealed] = useState(false);
  const [isViewsUnlocked, setIsViewsUnlocked] = useState(false);
  const [viewsPassword, setViewsPassword] = useState('');
  const [viewsPasswordError, setViewsPasswordError] = useState('');
  const [viewWriting, setViewWriting] = useState(() => {
    try {
      const searchParams = new URLSearchParams(window.location.search);
      const sharedView = searchParams.get('view');

      if (sharedView !== null) {
        return sharedView;
      }

      return window.localStorage.getItem('views-writing') || '';
    } catch {
      return '';
    }
  });
  const [currentSongIndex, setCurrentSongIndex] = useState(0);
  const [currentSongPreviewIndex, setCurrentSongPreviewIndex] = useState(0);
  const intervalRef = useRef(null);
  const songPreviewIntervalRef = useRef(null);
  const stackTrackRef = useRef(null);
  const stackTransitionRef = useRef(true);
  const loopedItems = [...sideItems, ...sideItems];
  const currentItem = sideItems[currentIndex];
  const hiddenNotePreviewSrc = Object.entries(modules)
    .find(([path]) => normalizeKey(getFileStem(path)) === 'note')?.[1]?.default ||
    Object.keys(modules)
      .map(path => modules[path].default || modules[path])
      .find(src => typeof src === 'string' && src.includes('note')) ||
    sideItems.find(item => item.type === 'image') ||
    sideItems[0] ||
    null;
  const currentSong = favoriteSongs[currentSongIndex];
  const previewSong = favoriteSongs[currentSongPreviewIndex];
  const viewsPasswordHint = '0904';
  const viewNote = `I know this might come as a surprise, and maybe you're not ready for something like this, but I wanted to be honest about how I feel.

I honestly don't know when I started liking you. All I know is that whenever we talk whether it's on a call or even through a simple text I feel genuinely happy. We don't talk that often (waise toh kam hi baat hoti hai), but whenever your message pops up, it automatically brings a smile to my face.

I know we're far away from each other, and I understand that distance can make things difficult. I also know you're focused on your goals and working hard, and I truly respect that.

I don't know if you feel the same way, but I didn't want to keep my feelings to myself anymore. If you do feel the same, I'd be really happy. And if you don't, I'll completely respect your feelings. I just hope this doesn't make things awkward between us, and that you won't ignore or ghost me.

To be honest, you're the kind of person I've always hoped to find. Maybe this is coming a little late, but they say it's never too late.

If there's ever a chance for us, I'll do my best to make sure you never feel pressured or burdened, whether it's because of the distance or anything else.

Take your time. There's no pressure to reply immediately. I just wanted to be honest with you. Whatever your answer is, I'll respect it.`;

  useEffect(() => {
    const updateStackStep = () => {
      const track = stackTrackRef.current;
      const firstCard = track?.querySelector('.stack-card');

      if (!track || !firstCard) {
        return;
      }

      const cardHeight = firstCard.getBoundingClientRect().height;
      const trackStyles = window.getComputedStyle(track);
      const gap = Number.parseFloat(trackStyles.rowGap || trackStyles.gap || '0') || 0;

      setStackStep(cardHeight + gap);
    };

    if (isAlbumOpen) {
      requestAnimationFrame(updateStackStep);
    }
    window.addEventListener('resize', updateStackStep);

    return () => window.removeEventListener('resize', updateStackStep);
  }, [sideItems.length, isAlbumOpen]);

  // Start / restart the loop whenever the available items change.
  useEffect(() => {
    console.log('discovered side items:', sideItems.map(s => s.src));
    if (!sideItems || sideItems.length === 0) return;
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setCurrentIndex(i => (i + 1) % sideItems.length);
      setStackIndex(i => i + 1);
    }, 3500);

    return () => clearInterval(intervalRef.current);
  }, [sideItems.length]);

  useEffect(() => {
    if (!favoriteSongs || favoriteSongs.length === 0) return;
    if (songPreviewIntervalRef.current) clearInterval(songPreviewIntervalRef.current);
    songPreviewIntervalRef.current = setInterval(() => {
      setCurrentSongPreviewIndex(index => (index + 1) % favoriteSongs.length);
    }, 3500);

    return () => clearInterval(songPreviewIntervalRef.current);
  }, [favoriteSongs.length]);

  useEffect(() => {
    if (stackIndex === sideItems.length) {
      const resetId = requestAnimationFrame(() => {
        stackTransitionRef.current = false;
        setStackIndex(0);
        requestAnimationFrame(() => {
          stackTransitionRef.current = true;
        });
      });

      return () => cancelAnimationFrame(resetId);
    }
  }, [stackIndex, sideItems.length]);

  useEffect(() => {
    if (!isAlbumOpen && !isFavoritesOpen && !isViewsOpen) {
      return undefined;
    }

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setIsAlbumOpen(false);
        setIsFavoritesOpen(false);
        closeViewsSection();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isAlbumOpen, isFavoritesOpen, isViewsOpen]);

  useEffect(() => {
    if (!isViewsPasswordOpen) {
      return undefined;
    }

    const handleKeyDown = event => {
      if (event.key === 'Escape') {
        setIsViewsPasswordOpen(false);
        setViewsPassword('');
        setViewsPasswordError('');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isViewsPasswordOpen]);

  useEffect(() => {
    try {
      window.localStorage.setItem('views-writing', viewWriting);
    } catch {
      // Ignore storage failures and keep the editor usable.
    }
  }, [viewWriting]);

  async function handleShareViewWriting() {
    const shareUrl = new URL(window.location.href);
    shareUrl.searchParams.set('view', viewWriting.trim());

    try {
      await navigator.clipboard.writeText(shareUrl.toString());
    } catch {
      window.prompt('Copy this share link', shareUrl.toString());
    }
  }

  function handleThumbClick(i) {
    stackTransitionRef.current = true;
    setCurrentIndex(i);
    setStackIndex(i);
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setCurrentIndex(idx => (idx + 1) % sideItems.length);
      setStackIndex(idx => idx + 1);
    }, 3500);
  }

  function closeViewsPasswordPrompt() {
    setIsViewsPasswordOpen(false);
    setViewsPassword('');
    setViewsPasswordError('');
  }

  function closeViewsSection() {
    setIsViewsOpen(false);
    setIsViewRevealed(false);
    setIsViewsUnlocked(false);
    setViewsPassword('');
    setViewsPasswordError('');
  }

  function openViewsSection() {
    if (isViewsUnlocked) {
      setIsViewsOpen(true);
      return;
    }

    setViewsPassword('');
    setViewsPasswordError('');
    setIsViewsPasswordOpen(true);
  }

  function handleViewsPasswordSubmit(event) {
    event.preventDefault();

    if (viewsPassword !== viewsPasswordHint) {
      setViewsPasswordError('Wrong password. Try again.');
      return;
    }

    setIsViewsUnlocked(true);
    setIsViewsPasswordOpen(false);
    setViewsPassword('');
    setViewsPasswordError('');

    setIsViewsOpen(true);
  }

  return (
    <main className={`page-shell ${isAlbumOpen || isFavoritesOpen || isViewsOpen ? 'page-shell-open' : 'page-shell-launcher'}`} aria-label="Photo, video, favorite songs, and views layout">
      <div className="ambient ambient-one" />
      <div className="ambient ambient-two" />

      {!isAlbumOpen && !isFavoritesOpen && !isViewsOpen ? (
        <section className="launch-stage" aria-label="Album launcher">
          <div className="launch-stage-grid">
            <button className="album-launcher glass-card" type="button" onClick={() => setIsAlbumOpen(true)}>
              <span className="album-launcher-media-wrap" aria-hidden="true">
                {currentItem && currentItem.type === 'video' ? (
                  <video className="album-launcher-media" src={currentItem.src} autoPlay muted loop playsInline />
                ) : (
                  <img src={currentItem?.src} alt="Album cover preview" className="album-launcher-media" />
                )}
              </span>
              <span className="album-launcher-copy">
                <span className="album-launcher-badge">Fav Photos</span>
                <span className="album-launcher-title">Photo album</span>
                <span className="album-launcher-subtitle">Click to view photos and videos</span>
              </span>
            </button>

            <button className="album-launcher favorites-launcher glass-card" type="button" onClick={() => setIsFavoritesOpen(true)}>
              <span className="favorites-launcher-media-wrap" aria-hidden="true">
                {previewSong?.artSrc ? (
                  <img src={previewSong.artSrc} alt="Song artwork preview" className="favorites-launcher-art" />
                ) : (
                  <span className={`favorites-launcher-note ${previewSong ? '' : 'favorites-launcher-note-empty'}`}>{previewSong ? '♪' : '+'}</span>
                )}
              </span>
              <span className="album-launcher-copy">
                <span className="album-launcher-badge">Some fav songs</span>
                <span className="album-launcher-title">Song list</span>
                <span className="album-launcher-subtitle">
                  {previewSong ? `Ready with ${favoriteSongs.length} song${favoriteSongs.length === 1 ? '' : 's'}` : 'Pair audio files in src/audio with posters in src/song-posters'}
                </span>
              </span>
            </button>

            <button className="album-launcher views-launcher glass-card" type="button" onClick={openViewsSection}>
              <span className="views-launcher-media-wrap" aria-hidden="true">
                {hiddenNotePreviewSrc ? (
                  <img src={hiddenNotePreviewSrc} alt="Hidden note preview" className="views-launcher-media" />
                ) : (
                  <span className="views-launcher-symbol">✦</span>
                )}
              </span>
              <span className="album-launcher-copy">
                <span className="album-launcher-badge">Views locked</span>
                <span className="album-launcher-title">Hidden Note</span>
                <span className="album-launcher-subtitle">Enter the password to open this section</span>
              </span>
            </button>
          </div>
        </section>
      ) : isAlbumOpen ? (
        <div className="album-modal" role="dialog" aria-modal="true" aria-label="Album page">
          <button type="button" className="album-modal-scrim" aria-label="Close album" onClick={() => setIsAlbumOpen(false)} />

          <section className="album-frame">
            <div className="album-frame-top">
              <button type="button" className="album-modal-close" aria-label="Close album" onClick={() => setIsAlbumOpen(false)}>
                <span aria-hidden="true">×</span>
              </button>
            </div>
            <div className="album-grid">
              <article className="hero-card glass-card" aria-label="Main screen">
                <div className="hero-media">
                  {currentItem && currentItem.type === 'video' ? (
                    <video
                      className="hero-video"
                      src={currentItem.src}
                      autoPlay
                      muted
                      loop
                      playsInline
                    />
                  ) : (
                    <img src={currentItem?.src} alt="Main" className="hero-media-media" />
                  )}
                  {/* decorative window removed - pink visuals cover this area now */}
                </div>
              </article>

              <div className="stack-column" aria-label="Side panels">
                <div
                  ref={stackTrackRef}
                  className={`stack-track ${stackTransitionRef.current ? 'stack-track-animated' : ''}`}
                  style={{ transform: `translateY(calc(-1 * ${stackIndex} * ${stackStep}px))` }}
                  onTransitionEnd={() => {
                    if (stackIndex === sideItems.length) {
                      stackTransitionRef.current = false;
                      setStackIndex(0);
                      requestAnimationFrame(() => {
                        stackTransitionRef.current = true;
                      });
                    }
                  }}
                >
                  {loopedItems.map((item, i) => {
                    const sourceIndex = i % sideItems.length;
                    return (
                      <article key={`${i}-${item.src}`} className="stack-card glass-card">
                        {item.type === 'video' ? (
                          <video src={item.src} className="stack-thumb" muted loop playsInline onClick={() => handleThumbClick(sourceIndex)} />
                        ) : (
                          <img src={item.src} alt={`thumb-${sourceIndex}`} className="stack-thumb" onClick={() => handleThumbClick(sourceIndex)} />
                        )}
                        <div className={`stack-visual stack-visual-${(sourceIndex % 3) + 1}`} />
                        <div className={`stack-visual stack-visual-${['sparkles', 'ring', 'clouds'][sourceIndex % 3]}`} />
                      </article>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
        </div>
      ) : isViewsOpen ? (
        <div className="views-modal" role="dialog" aria-modal="true" aria-label="Views page">
          <button type="button" className="album-modal-scrim" aria-label="Close views" onClick={closeViewsSection} />

          <section className="album-frame views-frame">
            <div className="album-frame-top">
              <button type="button" className="album-modal-close" aria-label="Close views" onClick={closeViewsSection}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="views-layout">
              <article className={`views-note glass-card ${isViewRevealed ? 'views-note-open' : ''}`} aria-label="Hidden note">
                <div className="views-note-content" aria-live="polite">
                  <span className="views-reveal-kicker">Hidden note</span>
                  <p className="views-note-body">{viewNote}</p>
                </div>

                <button
                  type="button"
                  className={`views-note-overlay ${isViewRevealed ? 'views-note-overlay-hidden' : ''}`}
                  onClick={() => setIsViewRevealed(true)}
                  aria-expanded={isViewRevealed}
                  aria-label={isViewRevealed ? 'Note revealed' : 'Reveal hidden note'}
                >
                
                  <span className="views-note-overlay-kicker">Hidden note</span>
                  <span className="views-note-overlay-title">Click to open</span>
                  <span className="views-note-overlay-hint">You will find something that I want you to know</span>
                </button>
              </article>

              <article className="views-editor glass-card" aria-label="Write your views">
                <div className="views-editor-header">
                  <span className="views-reveal-kicker">Your views</span>
                  <span className="views-editor-subtitle">
                    Write whatever you feel about me and just be yourself
                  </span>
                  <h2>Type your note here</h2>
                </div>

                <label className="views-editor-field" htmlFor="views-writing-input">
                  
                  <textarea
                    id="views-writing-input"
                    className="views-editor-input"
                    value={viewWriting}
                    onChange={event => setViewWriting(event.target.value)}
                    placeholder="Write your views here..."
                  />
                </label>

                <button type="button" className="views-editor-send" onClick={handleShareViewWriting}>
                  Share link
                </button>
              </article>
            </div>
          </section>
        </div>
      ) : (
        <div className="favorites-modal" role="dialog" aria-modal="true" aria-label="Favorite songs page">
          <button type="button" className="album-modal-scrim" aria-label="Close favorites" onClick={() => setIsFavoritesOpen(false)} />

          <section className="album-frame favorites-frame">
            <div className="album-frame-top">
              <button type="button" className="album-modal-close" aria-label="Close favorites" onClick={() => setIsFavoritesOpen(false)}>
                <span aria-hidden="true">×</span>
              </button>
            </div>

            <div className="songs-layout">
              <article className="hero-card glass-card songs-hero" aria-label="Favorite songs player">
                <div className="songs-hero-media">
                  <div className="songs-hero-poster" aria-hidden="true">
                    {currentSong?.artSrc ? (
                      <img src={currentSong.artSrc} alt="" className="songs-hero-art" />
                    ) : (
                      <span className="songs-hero-fallback">♪</span>
                    )}
                  </div>
                  <div className="songs-hero-copy">
                    <p className="songs-hero-kicker">Fav songs</p>
                    <h2>{currentSong ? currentSong.title : 'Add audio files to src/audio'}</h2>
                    <p>
                      {favoriteSongs.length > 0
                        ? `Your favorites list has ${favoriteSongs.length} track${favoriteSongs.length === 1 ? '' : 's'}.`
                        : 'Drop mp3, m4a, wav, ogg, or webm files into src/audio to build this section.'}
                    </p>
                  </div>
                </div>
                {currentSong ? <audio className="songs-audio" src={currentSong.src} controls autoPlay /> : null}
              </article>

              <div className="songs-list glass-card" aria-label="Favorite songs list">
                {favoriteSongs.length > 0 ? (
                  favoriteSongs.map((song, index) => (
                    <button
                      key={`${song.src}-${index}`}
                      type="button"
                      className={`song-item ${index === currentSongIndex ? 'song-item-active' : ''}`}
                      onClick={() => setCurrentSongIndex(index)}
                    >
                      <span className="song-item-art-wrap" aria-hidden="true">
                        {song.artSrc ? (
                          <img src={song.artSrc} alt="" className="song-item-art" />
                        ) : (
                          <span className="song-item-art song-item-art-fallback">♪</span>
                        )}
                      </span>
                      <span className="song-item-meta">
                        <span className="song-item-title">{song.title}</span>
                        <span className="song-item-subtitle">Tap to play this track</span>
                      </span>
                      <span className="song-item-icon" aria-hidden="true">♪</span>
                    </button>
                  ))
                ) : (
                  <div className="songs-empty">
                    <span className="song-item-icon songs-empty-icon" aria-hidden="true">+</span>
                    <p>No songs added yet.</p>
                    <p>Place audio files in src/audio and poster images in src/song-posters.</p>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {isViewsPasswordOpen ? (
        <div className="views-password-modal" role="dialog" aria-modal="true" aria-label="Unlock views section">
          <button type="button" className="views-password-scrim" aria-label="Close password prompt" onClick={closeViewsPasswordPrompt} />

          <form className="views-password-card glass-card" onSubmit={handleViewsPasswordSubmit}>
            <div className="views-password-copy">
              <span className="views-reveal-kicker">Password required</span>
              <h2>Unlock hidden views</h2>
              <p>Only people with the password can open this section.</p>
            </div>

            <label className="views-password-field" htmlFor="views-password-input">
              <span className="views-password-label">Password</span>
              <input
                id="views-password-input"
                className="views-password-input"
                type="password"
                autoComplete="current-password"
                value={viewsPassword}
                onChange={event => {
                  setViewsPassword(event.target.value);
                  if (viewsPasswordError) {
                    setViewsPasswordError('');
                  }
                }}
                placeholder="Enter password"
                autoFocus
              />
            </label>

            {viewsPasswordError ? <p className="views-password-error" role="alert">{viewsPasswordError}</p> : null}

            <div className="views-password-actions">
              <button type="button" className="views-password-cancel" onClick={closeViewsPasswordPrompt}>
                Cancel
              </button>
              <button type="submit" className="views-password-submit">Open views</button>
            </div>
          </form>
        </div>
      ) : null}
      <Analytics />
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
