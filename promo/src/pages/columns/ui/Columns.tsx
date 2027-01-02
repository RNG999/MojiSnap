import { STYLE_TOKENS } from "../../../shared/config";
import { just, NOOP, nothing } from "../../../shared/lib";
import type { ClipId, ClipItem } from "../../../shared/model";
import { ClipPanel, SlideLayout } from "../../../shared/ui";

const PAPER_CLIP_TEXT =
  "紙の本では、読むことと書き留めることが途切れず行き来する。しかし画面上の文書では、段組みや折り返し改行が引用の妨げになる。こうした細かな摩擦が重なると、読者は思索の流れを断ち切られてしまう。\n\nWhen readers copy across multi-column layouts, broken line wraps force tedious manual cleanup before notes can be saved. 行の幾何情報から構造を復元することで、自然な文章のまま手元に残せる。";

const PAPER_ITEMS: readonly ClipItem[] = [
  {
    id: "paper-1" as ClipId,
    text: PAPER_CLIP_TEXT,
    thumb: nothing(),
    createdAt: Date.now() - 8_000,
    extractedText: nothing(),
  },
];

export function ColumnsSlide() {
  return (
    <SlideLayout
      title="崩れやすい段組みも、自然な文章のまま"
      subtitle="2段組みの論文や資料から、折り返し改行を整えて読みやすい段落へ"
      right={
        <div
          style={{
            padding: "5px 12px",
            borderRadius: 7,
            background: "#ffffff",
            border: "1px solid rgba(28, 25, 23, 0.12)",
            fontFamily: STYLE_TOKENS.fontMono,
            fontSize: 12.5,
            fontWeight: 600,
            color: STYLE_TOKENS.inkMuted,
          }}
        >
          2段組み・日英混在対応
        </div>
      }
      overlay={
        <ClipPanel
          items={PAPER_ITEMS}
          runningJobs={[]}
          copySepId="blank"
          visible
          previewId={just(PAPER_ITEMS[0].id)}
          onChangeCopySep={NOOP}
          onCancelJob={NOOP}
          onDeleteItem={NOOP}
          onClearAll={NOOP}
          onStartOcr={NOOP}
          onChangeSearch={NOOP}
          onClearSearch={NOOP}
          onToggleSelect={NOOP}
          onClearSelection={NOOP}
          onFocusItem={NOOP}
          onTogglePreview={NOOP}
          onClosePreview={NOOP}
          onCopyOne={NOOP}
          onBatchCopy={NOOP}
          onZoom={NOOP}
          onCloseZoom={NOOP}
          onClose={NOOP}
        />
      }
    >
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#fcfbf8",
          color: "#292524",
          padding: "36px 84px",
          boxSizing: "border-box",
          display: "flex",
          flexDirection: "column",
          gap: 22,
        }}
      >
        <div style={{ textAlign: "center", borderBottom: "1px solid #e7e5e4", paddingBottom: 14 }}>
          <div
            style={{
              fontFamily: STYLE_TOKENS.fontSerif,
              fontSize: 23,
              fontWeight: 700,
              color: STYLE_TOKENS.ink,
              letterSpacing: "-0.01em",
            }}
          >
            Active Reading and Minimal Friction in Digital Margins
          </div>
          <div style={{ fontSize: 13, color: STYLE_TOKENS.inkSubtle, marginTop: 5 }}>
            K. Sato, M. Takahashi — Proceedings of Document Interaction, 2026
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "548px 1fr",
            gap: 76,
            fontFamily: STYLE_TOKENS.fontSerif,
            fontSize: 15,
            lineHeight: 1.88,
          }}
        >
          {/* 左カラム: ページ下端まで自然な論文密度で埋める */}
          <div>
            <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6 }}>1. Introduction</div>
            <p style={{ margin: "0 0 12px" }}>
              紙の本では、読むことと書き留めることが途切れず行き来する。しかし画面上の文書では、段組みや折り返し改行が引用の妨げになる。
            </p>
            <p style={{ margin: "0 0 20px" }}>
              こうした細かな摩擦が重なると、読者は思索の流れを断ち切られてしまう。
            </p>

            <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6, opacity: 0.55 }}>
              3. Layout Analysis
            </div>
            <p style={{ margin: "0 0 12px", opacity: 0.55 }}>
              行間と字下げの統計量から論理的な段落境界を推定し、紙面幅による折り返しのみを結合する。これにより複数段組みの学術文書でも読み順が保たれる。
            </p>
            <p style={{ margin: "0 0 20px", opacity: 0.45 }}>
              Recursive XY-Cut partitions columns before intra-column lines are ordered top to
              bottom.
            </p>

            <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6, opacity: 0.4 }}>
              4. Discussion
            </div>
            <p style={{ margin: 0, opacity: 0.4 }}>
              行末ハイフンの再結合と句読点判定を組み合わせることで、日英混在の抜粋でも手直しの手間を最小限に抑えられる。
            </p>
          </div>

          {/* 右カラム: 上部にハイフン折り返し段落をくっきり見せる */}
          <div>
            <div style={{ fontWeight: 700, fontSize: 14.5, marginBottom: 6 }}>2. Observation</div>
            <p style={{ margin: "0 0 12px" }}>
              When readers copy across multi-col-
              <br />
              umn layouts, broken line wraps force tedious manual cleanup before notes can be saved.
            </p>
            <p style={{ margin: 0 }}>
              行の幾何情報から構造を復元することで、自然な文章のまま手元に残せる。
            </p>
          </div>
        </div>
      </div>
    </SlideLayout>
  );
}
