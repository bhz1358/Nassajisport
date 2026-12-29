// The drawings of the voice rooms: tool icons, the headset over a talking fan, the sound bars.

const D = {
  invite: "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 20c.6-3.8 3.4-6 7-6 1.6 0 3 .4 4.2 1.2M18 13v7M14.5 16.5h7",
  hand: "M8 12V5.5a1.5 1.5 0 0 1 3 0V11V4a1.5 1.5 0 0 1 3 0v7V5.5a1.5 1.5 0 0 1 3 0V14c0 4.5-2.5 7-6 7-3 0-4.5-1.5-6-4l-2-3.6a1.5 1.5 0 0 1 2.5-1.6L8 14z",
  report: "M5 21V4M5 4.5h11.5L14 8.5l2.5 4H5",
  leave: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9",
  power: "M12 3v8M7 6.2a8 8 0 1 0 10 0",
  listen: "M4 15v-2a8 8 0 0 1 16 0v2M4 14.5h3v6H5.5A1.5 1.5 0 0 1 4 19zM20 14.5h-3v6h1.5A1.5 1.5 0 0 0 20 19z",
  kick: "M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 20c.6-3.8 3.4-6 7-6 1.3 0 2.5.3 3.5.8M16 15.5l5 5M21 15.5l-5 5",
  link: "M9.5 14.5l5-5M11 6.5l1.5-1.5a4.2 4.2 0 0 1 6 6L17 12.5M13 17.5L11.5 19a4.2 4.2 0 0 1-6-6L7 11.5",
  lock: "M6 11h12v9.5H6zM8.5 11V7.5a3.5 3.5 0 0 1 7 0V11",
  like: "M7 10.5V20H3.5v-9.5zM7 10.5L11 3a2.5 2.5 0 0 1 2.5 2.5V9H19a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.8 20H7",
  clock: "M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17M12 7.5V12l3 2",
  poll: "M5 20V11M12 20V4M19 20v-6M3 20.5h18",
  edit: "M4 20h4L19 9l-4-4L4 16zM13 7l4 4",
  chat: "M4 5h16v11H11l-4.5 4v-4H4zM8 9h8M8 12.5h5",
  bin: "M4.5 7h15M9.5 7V4h5v3M6.5 7l1 13.5h9l1-13.5M10.5 11v5.5M13.5 11v5.5",
  send: "M4 12h15M11 5L4 12l7 7",
  close: "M6 6l12 12M18 6L6 18",
};
export type ToolName = keyof typeof D;

export const ToolIcon = ({ name, size = 24 }: { name: ToolName; size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={D[name]} />
  </svg>
);

export const Crown = ({ size = 16 }: { size?: number }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-2 11H5zM5 19.5h14V21H5z" fill="currentColor" /></svg>
);

/** Laid over a round picture, larger than it: the band above, the cups at the ears, the microphone at the mouth. */
export const Headset = () => (
  <svg className="vheadset" viewBox="0 0 100 100" aria-hidden="true">
    <path d="M9 50a41 41 0 0 1 82 0" fill="none" stroke="#14110c" strokeWidth="9" strokeLinecap="round" />
    <path d="M9 50a41 41 0 0 1 82 0" fill="none" stroke="var(--acc-500)" strokeWidth="5" strokeLinecap="round" />
    <path d="M10 66c1 17 14 25 31 25" fill="none" stroke="#14110c" strokeWidth="6" strokeLinecap="round" />
    <path d="M10 66c1 17 14 25 31 25" fill="none" stroke="var(--acc-500)" strokeWidth="3" strokeLinecap="round" />
    <g fill="var(--acc-600)" stroke="#14110c" strokeWidth="2">
      <rect x="2" y="44" width="15" height="27" rx="7" />
      <rect x="83" y="44" width="15" height="27" rx="7" />
      <rect x="36" y="85" width="17" height="11" rx="5.5" fill="#3ddc84" />
    </g>
  </svg>
);

/** Sound bars: they move inside an element with the class is-talking, and lie flat otherwise. */
export const Bars = () => <span className="vbars" aria-hidden="true"><i /><i /><i /><i /></span>;
