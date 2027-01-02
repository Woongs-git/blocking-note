import { KEYS } from "../common/keys.js";
import IconButton from "../common/IconButton.jsx";
import { GRID_SIZES } from "../model/stage/stage.js";

// 무대 왼쪽 도구창의 보기 도구. 옮기기와 맞추기는 기본 화면에서 벗어났을 때만 나온다
export function ViewTools({ paths, onTogglePaths, grid, gridSize, onToggleGrid, onGridSize, backstage, onToggleBackstage, zoom, isHome, tool, onTool, onHome }) {
  return (
    <>
      <hr />
      <IconButton shape="grid" name={grid ? "격자 끄기" : "격자 켜기"} text="격자" className={grid ? "on" : undefined} onClick={onToggleGrid} />
      {grid && (
        <select
          aria-label="격자 한 칸의 크기"
          title="격자 한 칸의 크기"
          value={gridSize}
          onChange={(e) => {
            onGridSize(Number(e.target.value));
            e.target.blur(); // 고른 뒤 화살표나 스페이스를 눌러도 격자가 바뀌지 않게
          }}
        >
          {GRID_SIZES.map((size) => <option key={size} value={size}>{size}m</option>)}
        </select>
      )}
      <IconButton shape="route" name={paths ? "경로 끄기" : "경로 켜기"} hint="그리는 길과 고른 이동 막대의 길은 늘 보임" text="경로" className={paths ? "on" : undefined} onClick={onTogglePaths} />
      <IconButton shape="backstage" name={backstage ? "백스테이지 숨기기" : "백스테이지 보기"} text="백스테이지" className={backstage ? "on" : undefined} onClick={onToggleBackstage} />
      <IconButton shape="magnify" name="끌어서 확대" hint={`두 손가락 벌리기, ${KEYS.command}+휠`} text="확대" aria-pressed={tool === "aim"} disabled={zoom >= 5 && tool !== "aim"} onClick={() => onTool("aim")} />
      {!isHome && (
        <>
          {zoom > 1 && <IconButton shape="hand" name="끌어서 무대 옮기기" hint="두 손가락으로 밀기, 휠 누른 채 끌기" text="옮기기" aria-pressed={tool === "hand"} onClick={() => onTool("hand")} />}
          <IconButton shape="whole" name="무대를 화면에 맞추기" text="맞추기" onClick={onHome} />
        </>
      )}
    </>
  );
}
