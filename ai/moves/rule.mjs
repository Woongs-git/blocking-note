// Python이 앱의 규칙을 부르는 창구. 표준 입력 [가린 글] → 표준 출력 [이름표들]
import { text } from "node:stream/consumers";
import { readByRule } from "../../src/model/words/rule.js";

console.log(JSON.stringify(JSON.parse(await text(process.stdin)).map(readByRule)));
