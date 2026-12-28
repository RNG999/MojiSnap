import { Badge, COLORS, canvasBase } from "../theme";

const STEPS = [
  {
    num: "01",
    key: "Alt + Shift + C",
    title: "範囲選択を起動",
    desc: "ショートカットまたはアイコンクリックで選択オーバーレイを表示（V で縦/横切替）",
  },
  {
    num: "02",
    key: "ドラッグ",
    title: "好きな範囲をスナップ",
    desc: "ローカル OCR が自動実行され、折り返し改行を整えて即クリップボードへコピー",
  },
  {
    num: "03",
    key: "Alt + Shift + V",
    title: "履歴から連結コピー",
    desc: "複数ページのスナップを好きな順に選択して一括連結。S キーで次の OCR へ即復帰",
  },
];

export function Shot4Usage() {
  return (
    <div
      style={{
        ...canvasBase,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "56px 72px",
        gap: 40,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Badge label="3-Step Workflow" tone="accent" />
        <h2 style={{ fontSize: 48, margin: 0, fontWeight: 800 }}>
          キーボード中心で、思考を止めずに文字起こし
        </h2>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 24 }}>
        {STEPS.map((s) => (
          <div
            key={s.num}
            style={{
              padding: 28,
              borderRadius: 18,
              background: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              display: "flex",
              flexDirection: "column",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: COLORS.accent }}>{s.num}</span>
              <span
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  padding: "4px 12px",
                  borderRadius: 8,
                  background: "rgba(255,255,255,0.1)",
                }}
              >
                {s.key}
              </span>
            </div>
            <div style={{ fontSize: 24, fontWeight: 700 }}>{s.title}</div>
            <div style={{ fontSize: 16, lineHeight: 1.65, color: COLORS.muted }}>{s.desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
