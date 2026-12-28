import { lazyStorage, settingsIn } from "../model/common/settings.js";

// 앱에서 localStorage를 쓰는 곳은 여기 하나다. 공연은 storage로(실패를 알려야 한다), 화면 설정은 settings로(실패해도 된다)
export const storage = lazyStorage(() => localStorage);
export const settings = settingsIn(storage);
export const savedTexts = () => Object.values(localStorage); // 저장된 글 모두. 공연, 따로 남긴 공연, 설정이 섞여 있다
