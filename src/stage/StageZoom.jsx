import IconButton from "../common/IconButton.jsx";
import { GRID_SIZES } from "../model/stage.js";

// 무대 오른쪽 위의 보기 도구. 백스테이지, 격자, 확대·축소
export function ZoomButtons({ grid, gridSize, onToggleGrid, onGridSize, backstage, onToggleBackstage, zoom, tool, onTool, onZoom, onFull }) {
  return (
    <div className="stage-tools zoom" role="group" aria-label="무대 보기">
      <IconButton shape="grid" name={grid ? "격자 끄기" : "격자 켜기"} className={grid ? "on" : undefined} onClick={onToggleGrid} />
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
      <IconButton shape="backstage" name={backstage ? "백스테이지 숨기기" : "백스테이지 보기"} className={backstage ? "on" : undefined} onClick={onToggleBackstage} />
      <IconButton shape="magnify" name="끌어서 확대" aria-pressed={tool === "aim"} disabled={zoom >= 5 && tool !== "aim"} onClick={() => onTool("aim")} />
      <IconButton shape="hand" name="끌어서 무대 옮기기" hint="휠을 누른 채 끌어도 돼요" aria-pressed={tool === "hand"} disabled={zoom <= 1} onClick={() => onTool("hand")} />
      <button aria-label="축소" title="축소" disabled={zoom <= 1} onClick={() => onZoom(1 / 1.5)}>−</button>
      <button className="percent" title="무대 전체 보기" disabled={zoom <= 1} onClick={onFull}>{zoom > 1 ? "전체 보기" : "100%"}</button>
      <button aria-label="확대" title="확대 (휠을 굴리거나 두 손가락을 벌려도 돼요)" disabled={zoom >= 5} onClick={() => onZoom(1.5)}>+</button>
    </div>
  );
}
