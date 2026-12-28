// 계정마다 공연 목록을 따로 둔다
import { KEY } from "./storage.js";

const MOVED = "blocking-note-moved"; // 옛 공연(KEY)을 어느 계정이 가져갔는지, 그 계정이 쓰는 목록의 이름

export const showsKey = (userId) => `${KEY}-${userId}`;
export const syncKey = (userId) => `blocking-note-sync-${userId}`;

// 로그인이 없던 때의 공연을 처음 로그인한 계정에 복사한다. 이 계정이 쓸 목록의 이름을 돌려준다
// "옛 목록을 쓴다"고 먼저 적고 복사한다. 그래서 자리가 모자라거나 중간에 꺼져도 첫 계정은 옛 목록을 그대로 쓴다
export function moveOldShows(storage, userId) {
  const mine = showsKey(userId);
  let using = mine;
  try {
    const moved = storage.getItem(MOVED);
    if (moved !== null) {
      const { userId: owner, key } = JSON.parse(moved);
      return owner === userId && key ? key : mine;
    }
    const old = storage.getItem(KEY);
    if (old === null) return mine;
    using = KEY;
    storage.setItem(MOVED, JSON.stringify({ userId, key: KEY }));
    storage.setItem(mine, old);
    storage.setItem(MOVED, JSON.stringify({ userId, key: mine }));
    return mine;
  } catch {
    return using;
  }
}
