import DropMenu from "../common/DropMenu.jsx";
import { KEYS } from "../common/keys.js";

// text: 마우스를 올리면 나오는 글, here: 이 컴퓨터에 저장됐는지, server: 서버에 저장됐는지. server가 없으면 메뉴에 까닭(reason)을 적는다
const LOOKS = {
  sending: { shape: "sending", text: "저장 중…", here: "저장됨", server: "보내는 중" },
  saved: { shape: "saved", text: "저장됨", here: "저장됨", server: "저장됨" },
  local: { shape: "notSaved", text: "이 컴퓨터에만 저장됨", here: "저장됨" },
  behind: { shape: "notSaved", text: "새 내용 받지 못함", here: "옛 내용" },
  failed: { shape: "notSaved", text: "저장 못 함", here: "브라우저에 저장할 수 없음" },
};
// 공연은 저장됐지만 음악이 아직일 때 버튼에 보일 것
const MUSIC_LOOKS = {
  sending: { shape: "sending", text: "음악 저장 중…" },
  local: { shape: "notSaved", text: "음악 저장 확인 필요" },
};
const MUSIC = { saved: "저장됨", sending: "보내는 중", missing: "파일 없음. 음악 막대를 눌러 선택" }; // 없으면 까닭(music.reason)을 적는다

// 저장이 어디까지 됐는지 보여 주는 메뉴. 저장 중에는 도넛이 돌고, 저장되면 체크로 바뀐다. 저장은 저절로 되고, "지금 저장"은 기다리지 않고 바로 서버로 보낸다
// state: sync.js의 saveState. reason: 서버에 못 보냈거나 못 받은 까닭. music: upload.js의 musicState
export default function SaveMenu({ state, reason, music, onSave }) {
  const { shape, text, here, server = reason } = { ...LOOKS[state], ...(state === "saved" && MUSIC_LOOKS[music?.state]) };
  return (
    <DropMenu id="save-menu" shape={shape} name={text} hint="고치면 저절로 저장됨" className={`save ${shape}`}>
      {(close) => (
        <>
          <button onClick={() => { close(); onSave(); }}>지금 저장 <kbd>{KEYS.save}</kbd></button>
          <p>이 컴퓨터 <small>{here}</small></p>
          {server && <p>서버 <small>{server}</small></p>}
          {music && <p>음악 <small>{MUSIC[music.state] ?? music.reason}</small></p>}
        </>
      )}
    </DropMenu>
  );
}
