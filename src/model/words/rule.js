// 규칙으로 말을 읽는다. 모델과 견주는 상대이고, 모델 파일을 못 읽을 때 대신 쓴다. 글은 names.js가 이름을 가린 것이다
// 답: [{ label, start, end }]. label은 who, from, to, beside, far, pace. 이동이 아니면 빈 배열

const NAMED = "[\uE000-\uE003]";
const WAY = "(?:(?:하수|상수|다운|업|무대|객석)\\s*)?(?:하수|상수|센터|다운|업|중앙|가운데|안쪽|앞|뒤|옆|왼쪽|오른쪽)(?:\\s*윙)?";
const PLACE = `(?:${NAMED}|${WAY}|[가-힣]+?)`; // 아는 곳이 아니면 낱말 하나
const BESIDE = "(?:\\s*(?:의\\s*)?(?<beside>바로\\s*[앞뒤옆]|[앞뒤옆]쪽?|근처|곁))?";
const START = "(?<=^|\\s|→|->)";

const PATTERNS = [
  ["from", new RegExp(`${START}(?<from>${PLACE})${BESIDE}(?:에서|에게서)`, "gd")],
  ["to", new RegExp(`${START}(?<to>${PLACE})${BESIDE}(?:\\s*쪽)?(?:으로|로)(?=\\s|$)`, "gd")],
  ["to", new RegExp(`${START}(?<to>${PLACE})${BESIDE}(?:\\s*쪽|에게|한테|까지)(?=\\s|$)`, "gd")],
  ["to", new RegExp(`${START}(?<to>${PLACE})${BESIDE}에(?=\\s*(?:올라|오른|오르|다가|가서|와서|선다|서\\b))`, "gd")],
  ["to", new RegExp(`(?:→|->)\\s*(?<to>${NAMED}|${WAY}|[가-힣]+)${BESIDE}`, "gd")],
];
const EXIT = /퇴장|나간(?=다)|나가(?=$|[\s고])|빠진(?=다)|빠져(?=$|\s)|사라진(?=다)/gd;
const ENTER = /등장|들어온(?=다)|들어와(?=$|\s)|나온(?=다)/gd;
const FAR = /(?:반|한두|한|두|세|네|다섯|몇|\d+)\s*(?:걸음|발짝|발(?=[\s만]|$))|\d+(?:\.\d+)?\s*(?:미터|m|센티)/gd;
const PACE = /뛰어|달려|재빨리|빨리|빠르게|급히|급하게|서둘러|천천히/gd;
const WHO = /[\uE000\uE001]|(?<=^|\s)(?:모두|다 같이|전원|다들)(?=\s|$)/gd;
const GOES = /간다|가고|가는|가 ?줘|가자|갑니다|온다|와 ?줘|오고|뛰|달려|걸어|이동|향한|향해|다가|물러|나선|나와|비켜|옮|올라|오른|가서|와서|모인|모여/;
const ENDS = /(?:로|쪽|까지)\s*$|→|->/; // "민수 소파로"처럼 가는 말 없이 끝나는 메모

export function readByRule(text) {
  const units = text.replaceAll(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g, "?"); // 두 칸짜리 글자도 하나로 세어, 자리가 [...text]와 같게 한다
  const found = [];
  const free = (start, end) => found.every((span) => end <= span.start || start >= span.end);
  const add = (label, [start, end]) => { if (free(start, end)) found.push({ label, start, end }); };
  const addAll = (label, pattern) => { for (const { indices } of units.matchAll(pattern)) add(label, indices[0]); };

  addAll("far", FAR);
  addAll("pace", PACE);
  if (GOES.test(units) || ENDS.test(units) || EXIT.test(units)) {
    for (const [label, pattern] of PATTERNS) {
      for (const { indices: { groups } } of units.matchAll(pattern)) {
        if (!free(...groups[label])) continue;
        add(label, groups[label]);
        if (groups.beside) add("beside", groups.beside);
      }
    }
  }
  EXIT.lastIndex = 0; // g가 붙은 것을 test로 쓰면 찾던 자리를 기억한다
  addAll("to", EXIT);
  if (!found.some(({ label }) => label === "to" || label === "far")) addAll("to", ENTER);
  if (!found.some(({ label }) => label === "to" || label === "far")) return [];
  addAll("who", WHO);
  return found.sort((a, b) => a.start - b.start);
}
