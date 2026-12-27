import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // 주소가 바뀌면 브라우저 저장소도 달라져서 기록이 사라진 것처럼 보인다. 그래서 포트를 고정한다.
  server: { host: "127.0.0.1", port: 5173, strictPort: true },
});
