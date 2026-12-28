// 다른 탭이 저장한 목록(latest)을 이 탭의 목록(mine)과 합친다
// unsaved: 이 탭에서 고치거나 지웠는데 저장하지 못한 공연의 id. 저장소의 옛 내용으로 덮지 않는다
// changed: 내용이 달라져서 새로 열어야 하는 공연의 id
export function mergeShows(mine, latest, unsaved) {
  const own = (id) => mine.find((s) => s.id === id);
  const isUnsaved = (s) => unsaved.includes(s.id);
  const kept = latest.map((s) => (isUnsaved(s) ? own(s.id) : s)).filter(Boolean);
  const onlyMine = mine.filter((s) => isUnsaved(s) && !latest.some((other) => other.id === s.id));
  return {
    shows: [...kept, ...onlyMine],
    changed: latest.filter((s) => !isUnsaved(s) && own(s.id)?.updatedAt !== s.updatedAt).map((s) => s.id),
  };
}

// 지운 공연들(removed) 가운데 되살릴 수 있는 것. 다른 탭에서 고쳐 목록에 다시 나타났으면 뺀다. 되살리면 새 내용을 옛것으로 덮게 된다
export const stillRemoved = (removed, shows) => removed.filter((r) => !shows.some((s) => s.id === r.id));
