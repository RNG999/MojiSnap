import { Badge, COLORS, canvasBase } from "../theme";

const SAMPLE_ITEMS = [
  {
    order: 1,
    text: "文章を構造として読み解くとき、行の折り返しや段組みの境界は本来、意味の区切りではない。",
    chars: 43,
    time: "1分前",
  },
  {
    order: 2,
    text: "ローカル環境で完結する文字認識は、読書の流れを止めずに必要な一節だけを静かに手元へ残す。",
    chars: 44,
    time: "たった今",
  },
];

export function Shot2Clipboard() {
  return (
    <div style={{ ...canvasBase, display: "flex", padding: "56px 64px", gap: 48 }}>
      <div
        style={{
          flex: "0 0 430px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          gap: 20,
        }}
      >
        <Badge label="クリップボード履歴 & 連結コピー" tone="accent" />
        <h2 style={{ fontSize: 46, lineHeight: 1.2, margin: 0, fontWeight: 800 }}>
          ページをまたぐ引用も
          <br />
          好きな順で連結コピー
        </h2>
        <p style={{ fontSize: 19, lineHeight: 1.65, color: COLORS.muted, margin: 0 }}>
          スナップした履歴を一覧管理。サムネイル拡大・全文プレビュー・空行/改行/なしの区切り切替までワンクリック。
        </p>
      </div>

      {/* クリップボードパネル UI モック */}
      <div
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: 560,
            borderRadius: 20,
            background: COLORS.surface,
            border: `1px solid ${COLORS.border}`,
            boxShadow: "0 28px 80px rgba(0,0,0,0.6)",
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "16px 20px",
              borderBottom: `1px solid ${COLORS.borderSubtle}`,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: 17, fontWeight: 700 }}>クリップボード</span>
              <span
                style={{
                  fontSize: 13,
                  padding: "2px 9px",
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.12)",
                }}
              >
                2
              </span>
            </div>
            <span
              style={{
                padding: "6px 12px",
                borderRadius: 8,
                background: "rgba(255,255,255,0.1)",
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              OCR (S)
            </span>
          </div>

          <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
            {SAMPLE_ITEMS.map((item) => (
              <div
                key={item.order}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: 16,
                  borderRadius: 14,
                  background: "rgba(56, 189, 248, 0.12)",
                  border: "1px solid rgba(56, 189, 248, 0.45)",
                }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 999,
                    background: COLORS.accent,
                    color: "#09090b",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 14,
                    fontWeight: 800,
                    flexShrink: 0,
                  }}
                >
                  {item.order}
                </span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 16, lineHeight: 1.5, color: COLORS.text }}>
                    {item.text}
                  </div>
                  <div style={{ fontSize: 13, color: COLORS.muted, marginTop: 6 }}>
                    {item.chars}文字 · {item.time}
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              padding: "16px 20px",
              borderTop: `1px solid ${COLORS.borderSubtle}`,
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <div style={{ display: "flex", gap: 8, fontSize: 14, color: COLORS.muted }}>
              <span
                style={{
                  padding: "6px 12px",
                  borderRadius: 8,
                  background: "rgba(255,255,255,0.14)",
                  color: COLORS.text,
                  fontWeight: 600,
                }}
              >
                空行
              </span>
              <span style={{ padding: "6px 12px" }}>改行</span>
              <span style={{ padding: "6px 12px" }}>なし</span>
            </div>
            <div
              style={{
                padding: "10px 20px",
                borderRadius: 10,
                background: COLORS.text,
                color: "#09090b",
                fontWeight: 700,
                fontSize: 15,
              }}
            >
              連結コピー (2件)
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
