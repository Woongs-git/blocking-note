// 글자 대신 그림 표시를 쓰는 버튼. 마우스를 올리면 이름, 단축키, 설명이 나온다(ButtonTip.jsx)
const SHAPES = {
  first: "M5 5h2.5v14H5zM19.5 5v14l-6-5v5l-6-7 6-7v5z",
  previous: "M15.5 4.5 17.6 6.6 12.2 12l5.4 5.4-2.1 2.1L8 12z",
  rewind: "M12 5v14l-8.5-7zM20.5 5v14L12 12z",
  forward: "M12 5v14l8.5-7zM3.5 5v14l8.5-7z",
  // 막대 두 개를 지나 천천히 가는 재생
  slow: "M4 5h2v14H4zM8 5h2v14H8zM12 5v14l8.5-7z",
  magnify: "M10 3a7 7 0 1 0 4.2 12.6l5 5 1.6-1.6-5-5A7 7 0 0 0 10 3zM10 5a5 5 0 1 1 0 10a5 5 0 0 1 0-10zM9 7h2v2h2v2h-2v2H9v-2H7V9h2z",
  hand: "M12 2l3.5 4H13v5h5V8.5l4 3.5-4 3.5V13h-5v5h2.5L12 22l-3.5-4H11v-5H6v2.5L2 12l4-3.5V11h5V6H8.5z",
  back: "M11 5l1.5 1.5L8 11h12v2H8l4.5 4.5L11 19l-7-7z",
  info: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 5a7 7 0 1 1 0 14a7 7 0 0 1 0-14zM11 10.5h2V17h-2zM11 7h2v2h-2z",
  undo: "M9 4v4h5a5.5 5.5 0 0 1 0 11H8v-2h6a3.5 3.5 0 0 0 0-7H9v4L3.5 9z",
  add: "M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z",
  person: "M12 3a4.5 4.5 0 1 0 0 9a4.5 4.5 0 0 0 0-9zM4 21c0-4.6 3.6-7.5 8-7.5s8 2.9 8 7.5z",
  // 위에서 본 탁자와 의자 둘
  table: "M4 8h16v8H4zM9 3h6v3H9zM9 18h6v3H9z",
  note: "M9 4.5 20 2v14a3 3 0 1 1-2-2.8V7.5L11 9v9.5a3 3 0 1 1-2-2.8z",
  // 네 귀퉁이. 전체 보기
  whole: "M3 3h6v2H5v4H3zM15 3h6v6h-2V5h-4zM3 15h2v4h4v2H3zM19 15h2v6h-6v-2h4z",
  close: "M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z",
  trash: "M9 3h6v2h5v2H4V5h5zM6 8.5h12L17 21H7zM9.5 11v7.5H11V11zM13 11v7.5h1.5V11z",
  // 글이 적힌 종이와 더하기
  addScript: "M4 3h13v9h-2V5H6v14h6v2H4zM8 7.5h5v1.6H8zM8 11h5v1.6H8zM16.5 14h2v2.5H21v2h-2.5V21h-2v-2.5H14v-2h2.5z",
  // 앞뒤로 선 두 사람
  group: "M9 4a3.8 3.8 0 1 0 0 7.6A3.8 3.8 0 0 0 9 4zM2 20c0-4 3-6.6 7-6.6s7 2.6 7 6.6zM15.5 4.2a3.8 3.8 0 0 1 0 7.2 6 6 0 0 0 0-7.2zM17.8 20c0-2.7-1-4.9-2.6-6.3 3.9-.2 6.8 2.3 6.8 6.3z",
  // 줄마다 체크. 전체 고르기
  checks: "M3.4 6.2 5.2 8 8.6 4.4l1.2 1.2L5.2 10.4 2.2 7.4zM12 6.2h9v2h-9zM3.4 15.2 5.2 17l3.4-3.6 1.2 1.2-4.6 4.8-3-3zM12 15.2h9v2h-9z",
  // 겹친 종이 두 장
  copy: "M8 3h12v13H8zM10 5v9h8V5zM4 7h2v11h10v2H4z",
  // 점에서 떠나는 길
  route: "M5.5 14.5a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM7 13.5C7 8.5 9.5 6.5 14 6.5V3l7 4.7-7 4.7V8.8c-3.4 0-4.7 1.4-4.7 4.7z",
  // 깃발. 여기가 첫 박
  flag: "M5 3h2v1h12l-3 4.5 3 4.5H7v8H5z",
  // 자판의 Enter
  enter: "M18 5h2v9H8.5v4L3 13l5.5-5v4H18z",
  grid: "M3 3h18v18H3zM4.5 4.5h4v4h-4zM4.5 10h4v4h-4zM4.5 15.5h4v4h-4zM10 4.5h4v4h-4zM10 10h4v4h-4zM10 15.5h4v4h-4zM15.5 4.5h4v4h-4zM15.5 10h4v4h-4zM15.5 15.5h4v4h-4z",
  // 뒤쪽(위)이 칠해진 무대
  backstage: "M3 4h18v16H3zM5 11v7h14v-7z",
  // 반은 어둡고 반은 밝은 동그라미
  theme: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 5v14a7 7 0 0 1 0-14z",
  pin: "M8 3h8v2h-1v6l3 3v2h-5v5l-1 1.5-1-1.5v-5H6v-2l3-3V5H8z",
  sound: "M4 9v6h4l5 4.5v-15L8 9zM15 8.5v7a4 4 0 0 0 0-7zM15 4.6v2a6 6 0 0 1 0 10.8v2a8 8 0 0 0 0-14.8z",
  soundOff: "M4 9v6h4l5 4.5v-15L8 9zM15.4 8 18 10.6 20.6 8 22 9.4 19.4 12 22 14.6 20.6 16 18 13.4 15.4 16 14 14.6 16.6 12 14 9.4z",
  // 위가 좁은 몸통과 기울어진 추
  metronome: "M9 3h6l4 18H5zM10.6 5 7.5 19h9L15.6 15l-3 .1L18.6 6.6 20.2 7.7 14.2 16.2 11 14.6 14.4 9.6 13.4 5z",
  // 가위: 손잡이 둘과 엇갈린 날
  cut: "M6 3a3.5 3.5 0 1 0 1.9 6.4L10.5 12l-2.6 2.6A3.5 3.5 0 1 0 9.4 16.1L21 4.5h-3L12 10.5 9.4 7.9A3.5 3.5 0 0 0 6 3zM6 5a1.5 1.5 0 1 1 0 3a1.5 1.5 0 0 1 0-3zM6 16a1.5 1.5 0 1 1 0 3a1.5 1.5 0 0 1 0-3zM13.5 13.5 18 19.5h3l-6-7.5z",
  pencil: "M4 16.5V20h3.5L18.1 9.4l-3.5-3.5zM16 4.5l3.5 3.5 1.2-1.2a1.4 1.4 0 0 0 0-2l-1.5-1.5a1.4 1.4 0 0 0-2 0z",
  // 상자로 내려가는 화살표
  download: "M10.8 3h2.4v8.2h4L12 16.6l-5.2-5.4h4zM4 15h2.4v3.6h11.2V15H20v6H4z",
  // 구멍 뚫린 이름표
  tag: "M3 4h9l9 9-8 8-10-9zM7.5 6.5a2 2 0 1 0 0 4a2 2 0 0 0 0-4z",
  play: "M7 4.5v15l12.5-7.5z",
  pause: "M6.5 5h4v14h-4zM13.5 5h4v14h-4z",
  next: "M8.5 4.5 6.4 6.6 11.8 12l-5.4 5.4 2.1 2.1L16 12z",
  // 왼쪽 칸이 있는 창과, 접고 펴는 방향
  hidePanel: "M3 4h18v16H3zM5 6v12h3V6zM10 6v12h9V6zM16.2 8.6v6.8L12 12z",
  hideBottom: "M3 4h18v16H3zM5 6v7h14V6zM5 15v3h14v-3zM8.6 7.6h6.8L12 11.8z",
  showBottom: "M3 4h18v16H3zM5 6v7h14V6zM5 15v3h14v-3zM8.6 11.6h6.8L12 7.4z",
};

// keys: 단축키. hint: 덧붙이는 설명. text: 그림 옆에 붙이는 짧은 글
export default function IconButton({ shape, name, keys, hint, text, ...rest }) {
  return (
    <button aria-label={name} data-tip={name} data-keys={keys} data-hint={hint} {...rest}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" fillRule="evenodd" aria-hidden="true"><path d={SHAPES[shape]} /></svg>
      {text}
    </button>
  );
}
