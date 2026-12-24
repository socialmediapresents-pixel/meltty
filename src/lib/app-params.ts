import { IS_APP } from "./constants";

/** アプリに入れる版だけ、個別の画面の入れ物を1枚用意する */
export const appOnlyParams = () => (IS_APP ? [{ id: "view" }] : []);
