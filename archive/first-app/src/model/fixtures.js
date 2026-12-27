// 테스트에서 함께 쓰는 장면
import { createShow } from "./show.js";

export const path = (...pts) => pts.map(([x, y]) => ({ x, y }));

export const sample = {
  ...createShow(),
  cues: [
    { id: "c1", line: "여기야!", speakerId: "me", memo: "", moves: { me: { path: path([-11, 4], [0, 4]) } } },
    { id: "c2", line: "", speakerId: null, memo: "", moves: { me: { path: path([0, 4], [2, 6], [5, 4]) } } },
    { id: "c3", line: "가지 마", speakerId: null, memo: "", moves: {} },
  ],
};
