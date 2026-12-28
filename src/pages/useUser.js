import { useEffect, useState } from "react";
import { api } from "../common/api.js";
import { settings } from "../common/browserStorage.js";

const KEY = "blocking-note-user"; // 마지막에 로그인한 계정. 인터넷이 끊긴 채 새로고침해도 계속 쓰게

function lastUser() {
  try {
    return JSON.parse(settings.read(KEY));
  } catch {
    return null;
  }
}

// 지금 누구인지. state: "checking"(묻는 중), "in", "out"
export function useUser() {
  const [now, setNow] = useState({ user: null, state: "checking" });

  function change(user) {
    settings.save(KEY, JSON.stringify(user));
    setNow({ user, state: user ? "in" : "out" });
  }

  useEffect(() => {
    api.me().then(
      ({ status, data }) => change(status === 200 ? data : null),
      () => change(lastUser()), // 서버에 묻지 못했다. 마지막 계정으로 계속 쓴다
    );
  }, []);

  return {
    ...now,
    signedIn: change,
    // 서버가 401을 주면 누구인지 다시 묻는다. 로그인이 풀렸거나, 다른 탭에서 계정을 바꾼 것이다
    askAgain: async () => {
      const { status, data } = await api.me();
      change(status === 200 ? data : null);
    },
    // 서버에 닿지 못하면 오류를 던진다. 쿠키가 남아 있는데 로그아웃한 것처럼 보이면 안 된다
    leave: async () => {
      await api.logout();
      change(null);
    },
  };
}
