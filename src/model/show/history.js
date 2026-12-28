// 되돌리기: 바꾸기 전 모습을 past에 차례로 쌓아 두고, 맨 위의 것을 꺼내 돌아간다.
const LIMIT = 100;

const sameContent = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// state: { show, actIndex, now, past } / next: { show, actIndex, now }
// key: 이어서 고치는 칸의 이름표. 바로 앞과 같으면 past에 쌓지 않아서, 글자마다가 아니라 한 번에 되돌아간다
export function applyChange(state, next, key) {
  if (sameContent(state.show, next.show)) return { ...state, actIndex: next.actIndex, now: next.now };
  const { past, key: lastKey, ...before } = state;
  const joined = key !== undefined && key === lastKey;
  return { show: next.show, actIndex: next.actIndex, now: next.now, key, past: joined ? past : [...past, before].slice(-LIMIT) };
}

export function undoChange(state) {
  const before = state.past.at(-1);
  return before ? { ...before, past: state.past.slice(0, -1) } : state;
}
