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
