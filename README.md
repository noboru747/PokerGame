# Ghost Poker 鬼牌撲克

德州撲克與抽鬼牌的牌桌遊戲。大廳把「玩法 (GameMode)」與「連線方式 (Connection)」分成兩軸，任意組合成一局。

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # engine 單元測試（Node 內建 test runner，零依賴）
```

線上版：https://pokergame.wanibanana.workers.dev

部署（Cloudflare Workers 靜態資源，需 Node ≥ 22.19）：

```bash
cd apps/web
npm run deploy  # = build + wrangler deploy，Worker 名稱見 wrangler.jsonc
```

## 架構

```
packages/engine/          純 TypeScript 規則，零依賴、無 I/O
  core/                   牌、種子亂數、GameModeDef 介面
  modes/holdem/           德州撲克：下注流程、邊池、牌型判斷、NPC
  modes/oldmaid/          抽鬼牌
apps/web/                 React + PixiJS
  lobby/                  大廳（GameMode × Connection）與牌桌頁
  net/                    GameSession 介面、LocalSession（單機）、連線方式登記
  pixi/                   單例 Pixi App、牌面 atlas、補間、CardLayer
  modes/<mode>/           各玩法的 Pixi 渲染器 + React 操作面板
  content/                生成素材的掛載點（ComfyUI / Ollama 產出）
```

**分層原則**

- **engine 是純函式**：`setup / apply / systemStep / view / botAction`。同一份程式在瀏覽器（單機）與伺服器（線上權威裁判）上跑。
- **view 會遮蔽資訊**：`view(state, playerId)` 只回傳該玩家看得到的內容；NPC 也只拿 view 做決策，不偷看底牌。測試會檢查 view 有沒有洩漏別人的底牌。
- **React 管流程，Pixi 管畫面**：React 把最新的 view 交給渲染器，渲染器輸出「每張牌應該在哪」(`CardPlacement[]`)，`CardLayer` 依 key 比對差異，再補間移動、翻牌、飛入或飛出。
- **新增玩法** = engine 加一個 `GameModeDef` + `modes/registry.ts` 登記渲染器與面板。
- **新增連線方式** = 實作 `GameSession`（`getView / subscribe / send`），畫面層不需要改。

**踩過的坑**

- Pixi v8 在同一頁建立又銷毀多個 `Application`，會弄壞共用的渲染資源。React StrictMode 的雙重掛載就會觸發。因此全站只用一個 Application（`pixi/pixiApp.ts`），切換玩法時只換渲染器。
- 54 張牌各用一張 RenderTexture 會拆散 batch，所以把整副牌烘焙到同一張 atlas。

## 路線圖

- [x] 德州撲克、抽鬼牌（單機 vs AI）
- [ ] 線上對戰：Supabase Edge Function（Deno，直接 import engine）當權威裁判，Postgres 存對局，Realtime 推送各自的 view
- [ ] ComfyUI 生成牌背、鬼牌、桌布 → `apps/web/public/art/`，在 `content/art.ts` 填上路徑
- [ ] Ollama 生成 NPC 角色與台詞（JSON）→ 取代 `NPC_NAMES`
