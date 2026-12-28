// 공연 하나를 파일로 내보내고 불러온다. 음악 소리는 들어 있지 않다(저작권). 받은 사람이 자기 음원을 다시 고른다
import { fillKinds } from "../flow/notes.js";
import { fillSongs } from "../music/songs.js";
import { isReadable } from "./storage.js";

const [APP, VERSION] = ["blocking-note", 2];

export const showFileText = (show) => JSON.stringify({ app: APP, version: VERSION, show });

// 남이 준 파일에는 앱이 만들지 않는 값이 있을 수 있다. 화면이 멈추거나 다른 서버로 연결되지 않게 확인한다
const LONGEST = 100_000; // 막대의 때와 길이. 하루쯤이다
const isColor = (value) => /^#[\da-f]{6}$/i.test(value);
const DEEPEST = 20; // 칸 속의 칸. 앱이 만드는 공연은 열 겹이 안 된다. 서버의 shows.py와 같은 값
const isShallow = (value, left = DEEPEST) => typeof value !== "object" || value === null || (left > 0 && Object.values(value).every((v) => isShallow(v, left - 1)));
const isSafe = (show) => {
  const { people, groups, acts } = show;
  return isShallow(show) &&
    [...people, ...groups].every((one) => isColor(one.color)) &&
    acts.flatMap((act) => act.setPieces).every(({ color }) => color === undefined || isColor(color)) && // 대도구에는 보통 색이 없다
    people.every(({ mark = "" }) => typeof mark === "string") &&
    acts.flatMap((act) => act.items).every((i) => i.t <= LONGEST && i.d <= LONGEST && (i.firstBeat === undefined || Number.isFinite(i.firstBeat)) && (i.groupId !== undefined || i.memberIds === undefined));
};

const update = (show) => fillSongs(fillKinds(show)); // 옛 모양이면 지금 모양으로 바꾼다

// 서버에서 받은 공연을 열어도 되는지
export const canReceive = (show, id) => isReadable(show) && show.id === id && isSafe(update(show));

// 같은 제목이 이미 있으면 뒤에 번호를 붙인다
export function freeTitle(title, titles) {
  let name = title;
  for (let n = 2; titles.includes(name); n += 1) name = `${title} (${n})`;
  return name;
}

// 파일의 글을 새 공연으로 읽는다. 늘 새 id를 주어서 원래 있던 공연을 덮지 않는다. titles: 이미 있는 제목들. 공연 파일이 아니면 null
export function readShowFile(text, id, titles) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    return null;
  }
  if (file?.app !== APP || file.version !== VERSION || !isReadable(file.show)) return null;
  const show = update(file.show);
  if (!isSafe(show)) return null;
  return { ...show, id, title: freeTitle(show.title, titles) };
}

// 윈도우와 맥에서 파일 이름에 못 쓰는 글자는 뺀다
export function fileNameOf({ title }) {
  const name = title.replace(/[\\/:*?"<>|\p{Cc}]/gu, " ").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "");
  return `${name || "공연"} 블로킹.json`;
}
