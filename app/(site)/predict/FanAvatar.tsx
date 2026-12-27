// On its own (nothing of the server in it), so client components can use it too.

/** The first letter of a real name; none for the placeholder «هوادار ۱۲۳۴» (a digit would look like a dot). */
const initialOf = (name: string) => {
  const c = [...name.replace(/^هوادار\s*/, "").trim()][0];
  return c && /\p{L}/u.test(c) ? c : undefined;
};

/** A fan's photo, or the first letter of their name on a coloured circle. */
export function FanAvatar({ name, src, size = 32, className = "" }: { name: string; src?: string; size?: number; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className={`fan-avatar ${className}`} style={{ width: size, height: size }} loading="lazy" />;
  }
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span className={`fan-avatar is-letter ${className}`} style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 45% 32%)` }} aria-hidden="true">
      {initialOf(name) ?? (
        <svg viewBox="0 0 24 24" width="60%" height="60%" aria-hidden="true">
          <circle cx="12" cy="8.5" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
