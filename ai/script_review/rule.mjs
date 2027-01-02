// Python이 앱의 규칙을 부르는 창구. 표준 입력 { lines, names } → 표준 출력 [{ kind, name, row }]
import { text } from "node:stream/consumers";
import { traceLines } from "../../src/model/script/trace.js";

try {
  const { lines, names } = JSON.parse(await text(process.stdin));
  console.log(JSON.stringify(traceLines(lines.join("\n"), names).map(({ kind, name, row }) => ({ kind, name, row }))));
} catch (error) {
  // JSON 오류의 글에는 대본이 섞일 수 있어서, 우리가 쓴 오류만 그대로 보인다
  console.error(/^\d+번째 줄/.test(error.message) ? error.message : `규칙을 돌리지 못함 (${error.name})`);
  process.exitCode = 1;
}
