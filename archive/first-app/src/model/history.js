// 되돌리기: 바꾸기 전 모습을 past에 차례로 쌓아 두고, 맨 위의 것을 꺼내 돌아간다.
const LIMIT = 100;

const sameContent = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// state: { show, cueId, past } / next: { show, cueId }
export function applyChange(state, next) {
  if (sameContent(state.show, next.show)) return { ...state, cueId: next.cueId };
  const before = { show: state.show, cueId: state.cueId };
  return { show: next.show, cueId: next.cueId, past: [...state.past, before].slice(-LIMIT) };
}

export function undoChange(state) {
  const before = state.past.at(-1);
  return before ? { ...before, past: state.past.slice(0, -1) } : state;
}
