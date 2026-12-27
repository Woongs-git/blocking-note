import { useEffect, useRef } from "react";
import CueEditor from "./CueEditor.jsx";
import { isBackstage } from "./model/path.js";
import { shownPath } from "./model/show.js";
import { positionLabel } from "./model/stage.js";

export default function CueList({
  show, cueId, person, placing, locked, onSelect, onEdit, onMove, onRemove, onRedraw, onTogglePlacing, children,
}) {
  const selected = useRef(null);
  // 중괄호가 꼭 있어야 한다. useEffect가 무언가를 돌려주면 React가 정리 함수로 여기고 실행한다.
  useEffect(() => {
    selected.current?.scrollIntoView({ block: "nearest" });
  }, [cueId]);

  return (
    <aside inert={locked}>
      <h1>동선</h1>
      <button className="start-button" aria-pressed={placing} onClick={onTogglePlacing}>
        {placing ? "✓ 다 옮겼어요" : "시작 자리 옮기기"}
      </button>
      <ol className="cues">
        {show.cues.map((cue, i) => {
          const current = !placing && cue.id === cueId;
          return (
            <li key={cue.id} ref={current ? selected : null}>
              <button className="cue" aria-current={current} onClick={() => onSelect(cue.id)}>
                {i + 1}. <CueLine cue={cue} people={show.people} />
                <small>{person.name}: {moveText(shownPath(show, person.id, cue.id))}</small>
                {cue.memo && (!current || locked) && <small className="memo">{cue.memo}</small>}
              </button>
              {current && !locked && (
                <CueEditor
                  cue={cue}
                  people={show.people}
                  isFirst={i === 0}
                  isLast={i === show.cues.length - 1}
                  onEdit={(changes) => onEdit(cue.id, changes)}
                  onMove={(by) => onMove(cue.id, by)}
                  onRemove={() => onRemove(cue.id)}
                  onRedraw={onRedraw}
                />
              )}
            </li>
          );
        })}
      </ol>
      {children}
    </aside>
  );
}

function CueLine({ cue, people }) {
  if (!cue.line) return "(대사 없음)";
  const speaker = people.find((p) => p.id === cue.speakerId);
  if (!speaker) return cue.line; // 카운트나 음악
  return <><b style={{ color: speaker.color }}>{speaker.name}</b> “{cue.line}”</>;
}

function moveText(path) {
  if (!path) return "제자리";
  const text = `${positionLabel(path[0])} → ${positionLabel(path.at(-1))}`;
  return isBackstage(path) ? `${text} (무대 뒤로 이동)` : text;
}
