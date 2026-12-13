const PATHS: Record<string, string> = {
  home: "M4 11.5 12 4l8 7.5V20a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1v-8.5Z",
  bolt: "M13 2 4 14h7l-1 8 9-12h-7l1-8Z",
  cart: "M5 7h15l-1.5 9h-12L5 7Zm0 0L4 4H2M9 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z",
  utensils: "M6 3v8a2 2 0 0 0 2 2v8M8 3v6M10 3v8M16 3c2 2 2 4 2 7v11M16 3v18",
  bus: "M5 16V7a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v9M5 16h14M7 19h.01M17 19h.01M5 12h14",
  heart: "M12 20s-7-4.4-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.6-7 9-7 9Z",
  book: "M5 4.5A2.5 2.5 0 0 1 7.5 2H20v18H7.5A2.5 2.5 0 0 0 5 22.5V4.5Z",
  bag: "M6 8h12l-1 12H7L6 8Zm3 0V6a3 3 0 0 1 6 0v2",
  shirt: "M8 4 4 7l2 2 2-1v12h8V8l2 1 2-2-4-3-2 2h-4L8 4Z",
  plane: "M2 12h8l4-7 2 1-2 6h6l2 2-2 2h-6l2 6-2 1-4-7H2l-1-2 1-2Z",
  play: "M8 5v14l12-7L8 5Z",
  spark: "M12 2l1.5 6.5L20 10l-6.5 1.5L12 18l-1.5-6.5L4 10l6.5-1.5L12 2Z",
  paw: "M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm8 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM6 15a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm12 0a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM12 20c3 0 5-2 5-4 0-2-2-3-5-3s-5 1-5 3c0 2 2 4 5 4Z",
  users: "M8 13a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8-1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 20c.5-3 2.5-4.5 5-4.5S12.5 17 13 20M14 20c.3-2 1.6-3.4 3.5-3.8",
  receipt: "M6 3h12v18l-2-1.5L14 21l-2-1.5L10 21l-2-1.5L6 21V3Zm3 5h6M9 11h6M9 15h4",
  landmark: "M3 9h18M4 9l8-5 8 5M6 9v8M10 9v8M14 9v8M18 9v8M3 20h18",
  gift: "M4 12h16v8H4v-8Zm8 8V12M4 12c0-2 2-4 4-4 2 2 4 4 4 4s2-2 4-4c2 0 4 2 4 4",
  circle: "M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z",
  help: "M9 9a3 3 0 1 1 3 3v2M12 17h.01",
  wallet: "M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm0 0V6a2 2 0 0 1 2-2h11M16 13h3",
  trending: "M3 17l6-6 4 4 7-8M14 7h6v6",
  arrows: "M7 7h11M15 4l3 3-3 3M17 17H6M9 14l-3 3 3 3",
  card: "M3 8h18v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Zm0 0V6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2M3 12h18",
  piggy: "M5 11a6 6 0 0 1 11-2h2a3 3 0 0 1 0 6h-1l-1 3h-3l-1-2H9l-1 2H5l-1-3a5 5 0 0 1 1-4Z",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0",
  eye: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  eyeOff: "M3 3l18 18M10 10a3 3 0 0 0 4 4M9.5 5.5A9 9 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.8M6.1 6.1C3.5 8 2 12 2 12s4 7 10 7a10 10 0 0 0 4-.8",
  bell: "M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Zm4 3a2 2 0 0 0 4 0",
  pie: "M12 3a9 9 0 1 0 9 9h-9V3Z",
  plus: "M12 5v14M5 12h14",
  back: "M15 5 8 12l7 7",
  logout: "M9 6H5v12h4M10 12h9M16 8l4 4-4 4",
  gear: "M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM4 13l1.8-.6a7 7 0 0 0 .4-1.4L5.4 9.4 7 7.8l1.6.8c.4-.3.9-.5 1.4-.6L11 6h2l.6 2c.5.1 1 .3 1.4.6l1.6-.8 1.6 1.6-.8 1.6c.2.4.3.9.4 1.4l1.8.6v2l-1.8.6a7 7 0 0 1-.4 1.4l.8 1.6-1.6 1.6-1.6-.8a7 7 0 0 1-1.4.4L13 22h-2l-.6-1.8a7 7 0 0 1-1.4-.4l-1.6.8L5.4 19l.8-1.6a7 7 0 0 1-.4-1.4L4 15v-2Z",
  download: "M12 4v10M8 10l4 4 4-4M5 19h14",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4",
  moon: "M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5Z",
};

export function Icon({ name, size = 22 }: { name: string; size?: number }) {
  const d = PATHS[name] ?? PATHS.circle;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}

export function Mark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M4 11.2 12 4l8 7.2V20H4V11.2Z" fill="currentColor" />
      <path d="M10 20v-5h4v5" fill="#1a1614" />
    </svg>
  );
}
