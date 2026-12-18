const P = {
  home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  convert: 'M4 7h11l-3-3M20 17H9l3 3M14 3h6v6M10 21H4v-6',
  rupee: 'M7 4h10M7 8h10M7 4c6 0 6 8 0 8h-1l8 8',
  quote: 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5',
  plating: 'M4 20h16M6 20V9l6-5 6 5v11M10 20v-6h4v6',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  hr: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M17 11a3 3 0 100-6M18 15c2.5.5 4 2.5 4 6',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 8.5h.01',
  db: 'M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3zM4 6v12c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3',
  admin: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  upload: 'M12 16V4M7 9l5-5 5 5M4 20h16',
  download: 'M12 4v12M7 11l5 5 5-5M4 20h16',
  plus: 'M12 5v14M5 12h14',
  x: 'M6 6l12 12M18 6L6 18',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM21 21l-5-5',
  send: 'M4 12l16-8-6 16-3-7z',
  edit: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  print: 'M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z',
  bell: 'M6 16V11a6 6 0 1112 0v5l2 2H4zM10 21h4',
  check: 'M5 12l5 5 9-10',
  folder: 'M3 6h6l2 2h10v11H3z',
  refresh: 'M20 11a8 8 0 10-2.3 5.7M20 4v7h-7',
  bot: 'M12 4v3M5 8h14v11H5zM9 13h.01M15 13h.01M9 17h6M2 12v4M22 12v4',
  file: 'M6 3h9l4 4v14H6zM14 3v5h5',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  menu: 'M4 6h16M4 12h16M4 18h16',
  key: 'M14 10a4 4 0 10-4 4l-6 6v2h3v-2h2v-2h2l1-1',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  calendar: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4',
  user: 'M12 11a4 4 0 100-8 4 4 0 000 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  arrowRight: 'M5 12h14M13 6l6 6-6 6',
  filter: 'M3 5h18l-7 8v6l-4 2v-8z',
  phone: 'M5 3h4l2 5-3 2a11 11 0 006 6l2-3 5 2v4a2 2 0 01-2 2A17 17 0 013 5a2 2 0 012-2z',
  clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 3',
  inbox: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  settings: 'M12 15a3 3 0 100-6 3 3 0 000 6zM19 12l2-1-2-4-2 .5-1.5-1L15 4h-4l-.5 2.5-1.5 1L7 7 5 11l2 1v0l-2 1 2 4 2-.5 1.5 1L11 20h4l.5-2.5 1.5-1 2 .5 2-4z',
  link: 'M10 14a4 4 0 006 0l3-3a4 4 0 00-6-6l-1 1M14 10a4 4 0 00-6 0l-3 3a4 4 0 006 6l1-1',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  sparkle: 'M12 3l2 6 6 2-6 2-2 6-2-6-6-2 6-2z',
};

export default function Icon({ name, size, style }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" width={size} height={size} style={style} aria-hidden="true">
      <path d={P[name] || P.file} />
    </svg>
  );
}
