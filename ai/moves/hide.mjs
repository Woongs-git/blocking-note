// Python이 앱의 이름 가리기를 부르는 창구. 표준 입력 { people, groups, pieces, texts } → 표준 출력 [{ text: 가린 글, names }]
import { text } from "node:stream/consumers";
import { hideNames } from "../../src/model/words/names.js";

const { people, groups, pieces, texts } = JSON.parse(await text(process.stdin));
const named = (names) => names.map((name, id) => ({ id, name }));
const show = { people: named(people), groups: named(groups) };
console.log(JSON.stringify(texts.map((said) => hideNames(said, show, { setPieces: named(pieces) }))));
