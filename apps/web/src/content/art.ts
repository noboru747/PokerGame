/**
 * 生成素材的掛載點。用 ComfyUI 產好圖後放到 apps/web/public/art/，在這裡填路徑即可替換；
 * 留 null 就用程式繪製的預設樣式。
 */
export const ART: {
  cardBack: string | null;
  joker: string | null;
  tableFelt: string | null;
} = {
  cardBack: null,
  joker: null,
  tableFelt: null,
};
