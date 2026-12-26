// Refuses messages with swearing, insults or sexual words, also when the letters are spread out
// («ک ی ر»), joined with signs («ک*یر») or stretched («کییییر»). Whole words are compared, so
// innocent ones stay («هیچ‌کس», «خرید», «سکسکه», «اشغال»). No list catches everything: an editor
// still reads each message before it is published.

/** The word itself, nothing added. */
const EXACT = new Set(
  (
    "کیر کیری کیرم کیرت کیرش کیرتو کیرمو کون کونی کونم کونت کونش کونده کونیا کست خر گه گوه گهی‌خور لخت ممه ممه‌ها اوبی ابنه سکس سکسی " +
    "نفهم نفهما کودن الاغ لجن حمال تخمی تخمیه تخمم تخمت ننتو ننت بگا گاییدن انی ان‌آقا پورن پورنو کاندوم شهوت سوپر‌سکس چس چسی گوز گوزو ریدی ریدم ریدید شاش " +
    "kir kiri kiram kirom kos koon kooni koni kuni sex sexy porn xxx ass dick cock pussy cunt jende jendeh lashi gooh goh khar"
  )
    .split(" ")
    .map((w) => w.replaceAll("\u200c", "")),
);
/** The start of a word: endings and suffixes may follow. */
const STEMS = (
  "کسکش کسخل کسخول کسننه کسننت کسمادر کسشر کسشعر کصکش کصخل کصننت کصشر کصشعر خارکس خوارکس خارکص جنده جندە جاکش کیرخور کونکش کونگشاد کوندە " +
  "حرومزاد حرامزاد حرومی حروملقمه حراملقمه مادرجنده مادرقحبه مادرخراب مادرسگ پدرسگ سگپدر تخمسگ تخمحروم قحبه فاحشه هرزه لاشی دیوث دیوس قرمساق پفیوز پدرسوخته " +
  "بیناموس بیشرف بیشعور بیغیرت بیهمهچیز احمق عوضی آشغال کثافت گایید گاییدم میگام بگام گوهخور گهخور گهنخور گوهنخور خفهشو خفهشید گمشو گمشید زرنزن زرمیزن " +
  "مرتیکه مردیکه زنیکه خایه پستون پستان دودول شومبول همجنسباز کونباز بچهباز سیکتیر سیهتیر " +
  "fuck motherfuck bitch bastard asshole whore slut nigger koskesh koskhol kosnan jakesh haromzad haroomzad madarjend kosemadar kososher " +
  "شرموط عاهره عاهرة منیوک کسامک کسمک ابنالقحبه ابنالکلب"
).split(" ");

const tidyLetters = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKC")
    .replace(/ي|ى|ێ/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/ۀ|ە/g, "ه")
    .replace(/[ـ\u064b-\u065f\u0670]/g, "")
    .replace(/[0@](?=[a-z])|(?<=[a-z])[0@]/g, (c) => (c === "0" ? "o" : "a"));

/** Endings a word split by spaces may have: «کس کشا» is bad, «هر کس کشورش» is not. */
const ENDINGS = new Set(["", "ا", "ی", "ه", "م", "ت", "ش", "ها", "های", "هایی", "ان", "ای", "م", "ین"]);
const isBad = (w: string, joined: boolean) =>
  joined ? STEMS.some((s) => w.startsWith(s) && ENDINGS.has(w.slice(s.length))) : EXACT.has(w) || STEMS.some((s) => w.startsWith(s));

function tokensOf(text: string): string[] {
  // Signs inside a word are a disguise; between words they only separate.
  const words = text
    .split(/\s+/)
    .flatMap((w) => (/^[\p{L}]{2,}([^\p{L}\p{M}]+[\p{L}]{2,})+$/u.test(w) ? w.split(/[^\p{L}]+/u) : [w.replace(/[^\p{L}]/gu, "")]))
    .filter(Boolean);
  // Letters standing alone in a row are one word.
  const out: string[] = [];
  let run = "";
  for (const w of [...words, ""]) {
    if (w.length === 1) run += w;
    else {
      if (run) out.push(run);
      run = "";
      if (w) out.push(w);
    }
  }
  return out;
}

/** The first bad word found, or undefined. */
export function badWord(text: string): string | undefined {
  const t = tidyLetters(text);
  const hidden = /[\u200b-\u200f\u2060-\u2064\u202a-\u202e\ufeff]/g;
  for (const version of [t.replace(/\u200c/g, " ").replace(hidden, ""), t.replace(hidden, "")]) {
    const words = tokensOf(version);
    for (let i = 0; i < words.length; i++) {
      for (let n = 1; n <= 3 && i + n <= words.length; n++) {
        const w = words.slice(i, i + n).join("");
        // As written, with stretched letters shortened, and with every double letter made single.
        for (const v of new Set([w, w.replace(/(.)\1{2,}/gu, "$1"), w.replace(/(.)\1+/gu, "$1")])) if (isBad(v, n > 1)) return v;
      }
    }
  }
  return undefined;
}
