import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import Footer from './Footer.jsx';
import Icon from './Icon.jsx';
import { heroAudio, site } from '../data/siteData.js';
import { createClassicalPlayer } from '../utils/classicalAudio.js';

export default function Layout() {
  const { pathname } = useLocation();
  const [heroIntro, setHeroIntro] = useState(() =>
    pathname === '/' &&
    !(typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  );
  const introActive = pathname === '/' && heroIntro;

  const [musicOn, setMusicOn] = useState(false);
  const [awaitingGesture, setAwaitingGesture] = useState(false);
  const [scrolledPastHero, setScrolledPastHero] = useState(false);
  const [showTop, setShowTop] = useState(false);
  const playerRef = useRef(null);
  const userStoppedRef = useRef(false);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    const onScroll = () => {
      setScrolledPastHero(window.scrollY > 240);
      setShowTop(window.scrollY > 560);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Start South Indian temple music when the website opens; keep playing until user stops it
  useEffect(() => {
    const player = createClassicalPlayer(heroAudio.src, heroAudio.volume);
    playerRef.current = player;
    let active = true;

    const unlockAndPlay = async (e) => {
      if (!active || userStoppedRef.current || player.isPlaying()) return;
      if (e?.target?.closest?.('[data-music-toggle]')) return;
      const fromGesture = Boolean(e);
      const started = await player.start({ fromGesture });
      if (!active) return;
      if (started) {
        setMusicOn(true);
        setAwaitingGesture(false);
        window.removeEventListener('pointerdown', unlockAndPlay);
        window.removeEventListener('click', unlockAndPlay);
        window.removeEventListener('touchend', unlockAndPlay);
        window.removeEventListener('keydown', unlockAndPlay);
      } else if (!fromGesture) {
        setAwaitingGesture(true);
      }
    };

    // Attempt immediate playback as soon as the website opens
    unlockAndPlay();

    // If browser blocked unmuted autoplay before interaction, start on first valid user gesture
    window.addEventListener('pointerdown', unlockAndPlay, { passive: true });
    window.addEventListener('click', unlockAndPlay, { passive: true });
    window.addEventListener('touchend', unlockAndPlay, { passive: true });
    window.addEventListener('keydown', unlockAndPlay, { passive: true });

    return () => {
      active = false;
      window.removeEventListener('pointerdown', unlockAndPlay);
      window.removeEventListener('click', unlockAndPlay);
      window.removeEventListener('touchend', unlockAndPlay);
      window.removeEventListener('keydown', unlockAndPlay);
      player.dispose();
      playerRef.current = null;
    };
  }, []);

  const toggleMusic = useCallback(async () => {
    const player = playerRef.current;
    if (!player) return;
    if (musicOn || player.isPlaying()) {
      userStoppedRef.current = true;
      setAwaitingGesture(false);
      player.stop();
      setMusicOn(false);
    } else {
      userStoppedRef.current = false;
      const ok = await player.start({ fromGesture: true });
      setMusicOn(ok);
      if (ok) setAwaitingGesture(false);
    }
  }, [musicOn]);

  const showFloatingMusic = pathname !== '/' || scrolledPastHero;

  return (
    <>
      <Navbar introActive={introActive} />
      <main>
        <Outlet context={{ setHeroIntro, musicOn, awaitingGesture, toggleMusic }} />
      </main>
      <Footer />
      {showFloatingMusic && (
        <button
          type="button"
          data-music-toggle
          className={`music-float ${musicOn ? 'on' : ''}`}
          onClick={toggleMusic}
          aria-pressed={musicOn}
          aria-label={musicOn ? `Stop ${heroAudio.label}` : `Play ${heroAudio.label}`}
        >
          <Icon name={musicOn ? 'volume' : 'mute'} size={18} />
          <span>{musicOn ? 'Stop Music' : awaitingGesture ? 'Tap for Music' : 'Play Music'}</span>
          {musicOn && (
            <span className="eq-bars" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
        </button>
      )}
      {showTop && (
        <button
          type="button"
          className="top-float"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll back to top"
          title="Back to top"
        >
          <Icon name="chevron" size={18} />
        </button>
      )}
      <a
        className="wa-float"
        href={`https://wa.me/${site.whatsapp}`}
        target="_blank"
        rel="noreferrer"
        aria-label="Chat on WhatsApp"
      >
        <Icon name="chat" size={22} />
        <span>Chat with us</span>
      </a>
    </>
  );
}
