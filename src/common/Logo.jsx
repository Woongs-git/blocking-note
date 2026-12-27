// 로고: "블로킹"의 첫 글자 ㅂ. 오른쪽 기둥 위의 점은 무대에 선 배우다. 브라우저 탭의 아이콘은 public/icon.svg에 따로 있다
export default function Logo() {
  return (
    <svg className="logo" viewBox="14 5 78 89" aria-hidden="true">
      <path d="M21 14V87H79V45M21 52H79" />
      <circle cx="79" cy="18" r="13" />
    </svg>
  );
}
