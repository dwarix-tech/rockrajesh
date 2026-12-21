const PATHS = {
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'M6 6l12 12M18 6L6 18',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  mail: 'M3 6h18v12H3z M3 7l9 6 9-6',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z M12 7.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7v5l3 2',
  play: 'M8 5v14l11-7z',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4z M8 6H4v1a4 4 0 0 0 4 4 M16 6h4v1a4 4 0 0 1-4 4 M12 13v4 M8 20h8 M10 17h4',
  medal: 'M12 10a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M8.5 3l3.5 6 M15.5 3L12 9 M12 12.5v3',
  award: 'M4 4h16v12H4z M8 9h8 M8 12h5 M14 16l1 5 2-1.5 2 1.5 1-5',
  music: 'M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  mask: 'M4 5h9v7a4.5 4.5 0 0 1-9 0V5z M7.5 9v.5 M10.5 9v.5 M6.5 13c1 1 3 1 4 0 M15 9h5v6a4 4 0 0 1-6 3.4',
  dance: 'M12 2.5a1.6 1.6 0 1 0 0 3.2 1.6 1.6 0 0 0 0-3.2z M12 7v6 M12 9l-4-2 M12 9l5 1 M12 13l-3 7 M12 13l4 6',
  karate: 'M12 3l7.5 3v5.5c0 4.8-3.2 8.2-7.5 9.5-4.3-1.3-7.5-4.7-7.5-9.5V6L12 3z M8.5 12.2l2.3 2.3 4.7-4.7',
  user: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21a8 8 0 0 1 16 0',
  check: 'M5 12l5 5 9-10',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  left: 'M15 6l-6 6 6 6',
  right: 'M9 6l6 6-6 6',
  chevron: 'M6 9l6 6 6-6',
  calendar: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
  image: 'M3 5h18v14H3z M3 16l5-5 4 4 3-3 6 6 M8.5 8.5a1 1 0 1 0 0 .01',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 20h16',
  lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
  chat: 'M4 5h16v11H9l-5 4z',
  whatsapp: 'M20 11.5a8.5 8.5 0 0 1-12.6 7.4L3 20l1.2-4.2A8.5 8.5 0 1 1 20 11.5z M9.2 8.7c.2-.4.4-.4.6-.4h.5c.2 0 .4.1.5.4l.7 1.7c.1.2 0 .4-.1.6l-.4.5c-.1.1-.1.3 0 .5.4.7 1 1.3 1.7 1.7.2.1.4.1.5 0l.5-.4c.2-.1.4-.2.6-.1l1.7.7c.3.1.4.3.4.5v.5c0 .2 0 .4-.4.6-.5.4-1.3.5-2.1.2-1.8-.6-3.4-2.2-4-4-.3-.8-.2-1.6.2-2.1z',
  instagram: 'M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z M17.5 6.5h.01',
  youtube: 'M3 8a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V8z M10 9l5 3-5 3V9z',
  volume: 'M11 5L6 9H3v6h3l5 4V5z M15.5 8.5a5 5 0 0 1 0 7 M18.5 6a8.5 8.5 0 0 1 0 12',
  mute: 'M11 5L6 9H3v6h3l5 4V5z M16 9l5 6 M21 9l-5 6',
  replay: 'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5',
  skip: 'M5 5l8 7-8 7V5z M15 5l8 7-8 7V5z',
  grid: 'M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z',
  users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M3 20a6 6 0 0 1 12 0 M16 4a3 3 0 0 1 0 6 M21 20a5 5 0 0 0-4-4.9',
  shield: 'M12 3l8 3v6c0 5-3.5 8.5-8 9.8-4.5-1.3-8-4.8-8-9.8V6l8-3z',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M20 20l-4.2-4.2',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 8.5-3 8.5h18s-3-1.5-3-8.5 M10.3 20a2 2 0 0 0 3.4 0',
  home: 'M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1z',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v18H6.5A2.5 2.5 0 0 1 4 18.5z M4 18.5A2.5 2.5 0 0 1 6.5 16H20',
  idcard: 'M3 5h18v14H3z M7 10a2 2 0 1 0 4 0 2 2 0 0 0-4 0 M6 15.5c.8-1.5 5.2-1.5 6 0 M14.5 10h4 M14.5 13.5h3',
  download: 'M12 4v12 M7 11l5 5 5-5 M4 20h16',
  printer: 'M6 9V4h12v5 M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2 M6 14h12v6H6z',
};

export default function Icon({ name, size = 20, className = '' }) {
  return (
    <svg
      className={`icon ${className}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'play' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name] || PATHS.star} />
    </svg>
  );
}
