// Pictures of the header menu (24×24, filled, even-odd). The menu is edited in the panel, so a
// link gets its picture from its address, else from the words of its Persian label.

const ICONS = {
  home: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  news: "M4 4h13v14a1.5 1.5 0 0 0 3 0V8h2v10.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18.5V6a2 2 0 0 1 2-2zM5 7.5v4h4.5v-4zM11 7.5v1.5h3.5V7.5zM11 10.5V12h3.5v-1.5zM5 14v1.5h9.5V14zM5 17v1.5h9.5V17z",
  team: "M8 3L2 6l2 6 3-1v10h10V11l3 1 2-6-6-3c-.5 1.7-2 3-4 3S8.5 4.7 8 3z",
  league: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4l3 2.2-1.2 3.6h-3.6L9 8.2z",
  video: "M4 5h12a2 2 0 0 1 2 2v2.5l4-2.5v10l-4-2.5V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
  chart: "M3 20h18v2H3zM4 11h4v8H4zM10 3h4v16h-4zM16 7h4v12h-4z",
  mic: "M12 2a4 4 0 0 1 4 4v5a4 4 0 0 1-8 0V6a4 4 0 0 1 4-4zM5 10h2v1a5 5 0 0 0 10 0v-1h2v1a7 7 0 0 1-6 6.9V20h3.5v2h-9v-2H11v-2.1A7 7 0 0 1 5 11z",
  moon: "M13 2.5A9.7 9.7 0 1 0 21.5 15 8.3 8.3 0 0 1 13 2.5zM18.5 3l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1L15.5 6l2.1-.9z",
  message: "M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-6.5L8 22.5V18H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM12 14.8l4-3.9a2.4 2.4 0 0 0-3.4-3.4l-.6.6-.6-.6A2.4 2.4 0 0 0 8 10.9z",
  camera: "M9 4h6l1.7 2.5H20a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.5a2 2 0 0 1 2-2h3.3zM12 8.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 10.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  quiz: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM11 16h2v2h-2zM8.2 9.5a3.8 3.8 0 1 1 5.8 3.2c-.8.5-1 .8-1 1.8h-2c0-1.9.7-2.7 1.9-3.5a1.8 1.8 0 1 0-2.7-1.5z",
  phone: "M6.5 2.5l3.2.6 1.5 4.4-2.2 2a13 13 0 0 0 5.5 5.5l2-2.2 4.4 1.5.6 3.2a2.5 2.5 0 0 1-2.5 3C10.5 20.5 3.5 13.5 3.5 5a2.5 2.5 0 0 1 3-2.5z",
  target: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 5.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z",
  fans: "M12 21S2.5 15 2.5 8.7A5 5 0 0 1 12 6.4a5 5 0 0 1 9.5 2.3C21.5 15 12 21 12 21z",
  star: "M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5-5.9-3.2-5.9 3.2 1.2-6.5L2.5 9.4l6.6-.9z",
  cup: "M7 3h10v2h4v3a4 4 0 0 1-4.4 4A5 5 0 0 1 13 14.9V18h3.5v3h-9v-3H11v-3.1A5 5 0 0 1 7.4 12 4 4 0 0 1 3 8V5h4zM5 7v1a2 2 0 0 0 2 2V7zM17 7v3a2 2 0 0 0 2-2V7z",
  pen: "M16.5 2.5l5 5L9 20l-6.5 1.5L4 15zM15 6.8l2.2 2.2 1.2-1.2-2.2-2.2z",
  search: "M10.5 3a7.5 7.5 0 0 1 6 12l4.7 4.7-1.5 1.5-4.7-4.7a7.5 7.5 0 1 1-4.5-13.5zM10.5 5.3a5.2 5.2 0 1 0 0 10.4 5.2 5.2 0 0 0 0-10.4z",
  app: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 5v12h8V5zM11 18.5V20h2v-1.5z",
  link: "M14 3h7v7h-2.5V7.3l-8 8-1.8-1.8 8-8H14zM4 5h7v2.5H5.5v11h11V13H19v7a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z",
  grid: "M3 3h18v18H3zM5 5v3.5h3.5V5zM10.2 5v3.5h3.6V5zM10.2 10.2v3.6h3.6v-3.6zM15.5 10.2v3.6H19v-3.6zM5 15.5V19h3.5v-3.5zM15.5 15.5V19H19v-3.5z",
  /** «کافه نساجی»: a cup whose steam is a sound wave. */
  cafe: "M3 10h14.5v1.2h1.3a3.7 3.7 0 0 1 0 7.4h-2A6.5 6.5 0 0 1 11 21.5H9.5A6.5 6.5 0 0 1 3 15zM17.5 13.3v2.2q0 .5-.1 1h1.4a1.6 1.6 0 0 0 0-3.2zM5.9 4.2a.9.9 0 0 1 1.8 0v2.8a.9.9 0 0 1-1.8 0zM9.350 2.2a.9.9 0 0 1 1.8 0v5a.9.9 0 0 1-1.8 0zM12.8 3.7a.9.9 0 0 1 1.8 0v3.3a.9.9 0 0 1-1.8 0z",
  bag: "M8 7V6a4 4 0 0 1 8 0v1h4l1 13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2L4 7zM10 7h4V6a2 2 0 0 0-4 0z",
  more: "M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z",
} as const;

/** One picture by its name. */
export const navPath = (name: keyof typeof ICONS): string => ICONS[name];

const BY_PATH: [string, keyof typeof ICONS][] = [
  ["/category/news/", "news"], ["/category/video/", "video"], ["/category/review/", "chart"], ["/category/press-conference/", "mic"],
  ["/category/midnight-stories/", "moon"], ["/category/youth/", "star"], ["/category/article/", "pen"], ["/category/hazfi-cup/", "cup"],
  ["/category/fan-reporter/", "camera"], ["/team/", "team"], ["/league/", "league"], ["/messages/", "message"], ["/fan-reporter/", "camera"],
  ["/quiz/", "quiz"], ["/penalty/", "league"], ["/crossword/", "grid"], ["/rooms/", "cafe"], ["/shop/", "bag"], ["/contact/", "phone"], ["/predict/", "target"], ["/ratings/", "star"], ["/fans/", "fans"], ["/match-reports/", "news"], ["/search/", "search"], ["/app/", "app"],
];
const BY_WORD: [RegExp, keyof typeof ICONS][] = [
  [/خانه|صفحه.?اصلی/, "home"], [/نیمه.?شب/, "moon"], [/نشست|رادیو|مصاحبه|پادکست/, "mic"], [/ویدیو|فیلم|رسانه|تلویزیون/, "video"], [/عکس|تصویر|گالری|خبرنگار/, "camera"],
  [/جدول|نتایج|بازی|لیگ/, "league"], [/جام|افتخار|قهرمان/, "cup"], [/پیش.?بینی/, "target"], [/پیام|نظر/, "message"], [/تماس|ارتباط/, "phone"], [/تحلیل|آمار/, "chart"],
  [/مقاله|یادداشت/, "pen"], [/تیم|بازیکن|باشگاه/, "team"], [/خبر/, "news"],
];

export function navIcon({ label, href }: { label: string; href: string }): string {
  const path = href.split(/[?#]/)[0];
  if (path === "/") return ICONS.home;
  const name = BY_PATH.find(([p]) => path.startsWith(p))?.[1] ?? BY_WORD.find(([w]) => w.test(label))?.[1];
  return ICONS[name ?? (/^https?:/i.test(href) ? "link" : path.startsWith("/category/") ? "news" : "more")];
}
