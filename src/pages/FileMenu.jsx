import DropMenu from "../common/DropMenu.jsx";

// 공연 화면의 "파일" 메뉴
export default function FileMenu({ onExport, onImport }) {
  return (
    <DropMenu id="file-menu" shape="file" name="파일" hint="내보내기, 불러오기">
      {(close) => (
        <>
          <button onClick={() => { close(); onExport(); }}>
            공연 파일로 내보내기 <small>음악 소리 제외</small>
          </button>
          <label className="file-button">
            공연 파일 불러오기 <small>새 공연으로 추가됨</small>
            <input type="file" accept=".json,application/json" onChange={(e) => { close(); onImport(e.target); }} />
          </label>
        </>
      )}
    </DropMenu>
  );
}
