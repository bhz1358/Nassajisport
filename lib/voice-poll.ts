import crypto from "node:crypto";
import type { Fan } from "./fans";
import { changeRoom, GONE, guard, openRoom, peopleIn, tellRoom } from "./voice";
import { pollProblem, shownPoll } from "./voice-rules";

// The question a room's host puts to everyone in the room. One at a time; who chose what is told to
// nobody. It goes with the room.

type Id = { fan: Fan; room: string; admin: boolean };
const NOT_HOST = { error: "این کار فقط با مدیر اتاق است." };
const tell = (room: string) => tellRoom(room, { poll: shownPoll(openRoom(room)?.poll) });

function mayRun({ fan, room, admin }: Id) {
  const r = openRoom(room);
  if (!r) return { error: GONE };
  return r.host === fan.id || admin ? undefined : NOT_HOST;
}

export const startPoll = (who: Id, q: string, options: string[]) =>
  guard(async () => {
    const no = mayRun(who);
    if (no) return no;
    const problem = pollProblem(q, options);
    if (problem) return { error: problem };
    const old = openRoom(who.room)?.poll;
    if (old && !old.closed) return { error: "یک نظرسنجی باز دارید؛ اول آن را تمام کنید." };
    changeRoom(who.room, () => ({ poll: { id: crypto.randomBytes(5).toString("hex"), q, options, votes: {} } }));
    await tell(who.room);
    return {};
  });

/** Ends the voting (the result stays), or takes the poll away. `id`: the poll the host was looking at. */
export const finishPoll = (who: Id, id: string, away: boolean) =>
  guard(async () => {
    const no = mayRun(who);
    if (no) return no;
    if (openRoom(who.room)?.poll?.id !== id) return {};
    changeRoom(who.room, (r) => ({ poll: away || !r.poll ? undefined : { ...r.poll, closed: true } }));
    await tell(who.room);
    return {};
  });

const telling = new Set<string>();
/** One choice for each fan; it can be changed until the poll ends. */
export const votePoll = (fan: Fan, room: string, id: string, choice: number) =>
  guard(async () => {
    if (!openRoom(room)) return { error: GONE };
    if (!(await peopleIn(room)).some((p) => p.identity === fan.id)) return { error: "برای رأی دادن وارد اتاق شوید." };
    const poll = openRoom(room)?.poll;
    if (!poll || poll.id !== id || poll.closed) return { error: "این نظرسنجی تمام شده است." };
    if (!Number.isInteger(choice) || choice < 0 || choice >= poll.options.length) return { error: "درخواست نامعتبر." };
    changeRoom(room, () => ({ poll: { ...poll, votes: { ...poll.votes, [fan.id]: choice } } }));
    // Many vote in the same moment: they are shown together.
    if (!telling.has(room)) {
      telling.add(room);
      setTimeout(() => {
        telling.delete(room);
        if (openRoom(room)) tell(room).catch((e) => console.error("voice:", (e as Error).message));
      }, 300);
    }
    return {};
  });
