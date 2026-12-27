import { lazyStorage, settingsIn } from "../model/settings.js";

// 앱에서 localStorage를 쓰는 곳은 여기 하나다. 공연은 storage로(실패를 알려야 한다), 화면 설정은 settings로(실패해도 된다)
export const storage = lazyStorage(() => localStorage);
export const settings = settingsIn(storage);
