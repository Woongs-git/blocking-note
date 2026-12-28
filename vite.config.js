import { cpSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 대본 PDF의 한글을 읽는 글자표를 완성본에도 넣는다 (src/script/pdf.js가 쓴다)
const copyCMaps = {
  name: "copy-pdf-cmaps",
  apply: "build",
  closeBundle: () => cpSync("node_modules/pdfjs-dist/cmaps", "dist/cmaps", { recursive: true }),
};

export default defineConfig({
  plugins: [react(), copyCMaps],
  optimizeDeps: { include: ["pdfjs-dist"] }, // 미리 준비해 둔다. 안 그러면 처음 PDF를 고를 때 화면이 새로고침된다
  // 주소가 바뀌면 브라우저 저장소도 달라져서 기록이 사라진 것처럼 보인다. 그래서 포트를 고정한다.
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
    proxy: { "/api": "http://127.0.0.1:8000" }, // 서버(FastAPI)로 넘긴다. 주소가 하나라서 쿠키가 그대로 오간다
    headers: { "Referrer-Policy": "no-referrer-when-downgrade" }, // 구글 버튼이 http://localhost에서도 되게
  },
});
