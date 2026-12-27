// 새로고침해도 보던 곳으로 돌아오게, 몇 장의 언제를 보고 있었는지 읽는다
import { totalOf } from "./flow.js";
import { clamp } from "./stage.js";

export function readView(show, text) {
  const start = { actIndex: 0, now: 0 };
  try {
    const { actIndex, now } = JSON.parse(text);
    const act = show.acts[actIndex];
    if (!act || !Number.isFinite(now)) return start;
    return { actIndex, now: clamp(now, 0, totalOf(act.items)) };
  } catch {
    return start; // 기억한 것이 없거나 읽을 수 없다
  }
}
