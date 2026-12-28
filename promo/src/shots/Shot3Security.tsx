import { Badge, COLORS, canvasBase } from "../theme";

const PILLARS = [
  {
    title: "外部送信ゼロ（100% ローカル処理）",
    desc: "スクショも認識テキストもお使いのブラウザ内（WebAssembly SIMD）だけで完結。クラウド送信・APIキー不要。",
  },
  {
    title: "SHA-256 完全性検証 & 厳格 CSP",
    desc: "初回のみ取得する公式 ONNX モデルは全ファイルを SHA-256 で検証。許可ホスト以外への通信を CSP で遮断。",
  },
  {
    title: "最小権限（activeTab のみ）",
    desc: "全サイト常時アクセス（<all_urls>）を要求せず、ユーザーが起動したタブだけ一時的に動作。",
  },
  {
    title: "極小の依存（ランタイム 4 パッケージ）",
    desc: "React / Lucide / ONNX Runtime Web のみのシンプル構成。初回キャッシュ後はオフラインでも動作。",
  },
];

export function Shot3Security() {
  return (
    <div
      style={{
        ...canvasBase,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "56px 72px",
        gap: 36,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", gap: 10 }}>
          <Badge label="Privacy First" tone="ok" />
          <Badge label="Minimal Dependencies" tone="accent" />
        </div>
        <h2 style={{ fontSize: 48, margin: 0, fontWeight: 800 }}>
          社外秘資料も、読書メモも、安心してローカル完結
        </h2>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 24,
        }}
      >
        {PILLARS.map((p) => (
          <div
            key={p.title}
            style={{
              padding: 28,
              borderRadius: 18,
              background: COLORS.surface,
              border: `1px solid ${COLORS.border}`,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ fontSize: 22, fontWeight: 700, color: COLORS.text }}>{p.title}</div>
            <div style={{ fontSize: 16, lineHeight: 1.65, color: COLORS.muted }}>{p.desc}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
