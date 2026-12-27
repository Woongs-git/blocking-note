// 화면 설정(격자, 칸 크기, 색)을 기억한다. 저장하지 못해도 화면이 멈추면 안 된다

// 브라우저 설정에 따라 localStorage는 이름만 불러도 오류가 날 수 있다. 그래서 쓸 때마다 find()로 찾는다
export const lazyStorage = (find) => ({
  getItem: (key) => find().getItem(key),
  setItem: (key, value) => find().setItem(key, value),
});

export const settingsIn = (storage) => ({
  read(key) {
    try {
      return storage.getItem(key);
    } catch {
      return null; // 한 번도 저장하지 않은 것과 같다
    }
  },
  save(key, value) {
    try {
      storage.setItem(key, value);
    } catch {
      // 기억하지 못할 뿐, 지금 화면은 그대로 쓸 수 있다
    }
  },
});
