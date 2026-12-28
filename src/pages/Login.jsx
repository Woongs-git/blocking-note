import { useEffect, useRef, useState } from "react";
import HomeStage from "./HomeStage.jsx";
import ThemeButton from "../common/ThemeButton.jsx";
import { api } from "../common/api.js";

const NO_SERVER = "서버에 연결할 수 없음. 잠시 뒤 새로고침";
const GOOGLE = "https://accounts.google.com/gsi/client?hl=ko";

// 구글이 만든 버튼은 구글의 파일을 불러와야 쓸 수 있다. 한 번만 불러온다
let loading = null;
function loadGoogle() {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = GOOGLE;
    script.onload = resolve;
    script.onerror = () => {
      loading = null; // 다음에 다시 불러 본다
      reject(new Error("구글 파일을 불러오지 못함"));
    };
    document.head.append(script);
  });
  return loading;
}

export default function Login({ onSignedIn }) {
  const [config, setConfig] = useState(null);
  const [message, setMessage] = useState("");
  const google = useRef(null); // 구글 버튼이 들어갈 자리

  async function signIn(ask) {
    setMessage("");
    try {
      const { status, data } = await ask();
      if (status === 200) onSignedIn(data);
      else setMessage("로그인 실패. 다시 시도");
    } catch {
      setMessage(NO_SERVER);
    }
  }

  useEffect(() => {
    api.config().then(({ data }) => setConfig(data), () => setMessage(NO_SERVER));
  }, []);

  useEffect(() => {
    if (!config?.googleClientId) return;
    let here = true;
    loadGoogle().then(() => {
      if (!here) return;
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: ({ credential }) => signIn(() => api.login(credential)),
      });
      window.google.accounts.id.renderButton(google.current, { theme: "outline", size: "large", text: "continue_with", width: "280", locale: "ko" });
    }, () => here && setMessage("구글에 연결할 수 없음. 잠시 뒤 새로고침"));
    return () => { here = false; };
  }, [config]);

  function testLogin(e) {
    e.preventDefault();
    const name = new FormData(e.target).get("name").trim();
    if (name) signIn(() => api.testLogin(name));
  }

  return (
    <main className="home">
      <section className="home-side">
        <header><img className="logo" src="/icon.svg" alt="" /><ThemeButton /></header>
        <h1>블로킹 노트</h1>
        <p className="about">배우가 언제, 어디로 걷는지<br />무대 위에 그려 두세요</p>
        <ul className="can-do">
          <li>동선을 그려서 기록</li>
          <li>대사와 함께 재생</li>
          <li>대본 PDF 넣기</li>
        </ul>
        <div className="google-button" ref={google} />
        {config?.testLogin && (
          <form className="starts" onSubmit={testLogin}>
            <input name="name" aria-label="시험용 이름" defaultValue="시험" maxLength="50" />
            <button>시험용 로그인</button>
          </form>
        )}
        <div className="home-notice" role="alert">{message && <p>{message}</p>}</div>
      </section>
      <HomeStage />
    </main>
  );
}
