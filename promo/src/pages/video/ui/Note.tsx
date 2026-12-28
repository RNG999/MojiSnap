import { STYLE_TOKENS } from "../../../shared/config";

function Caret({ visible }: { readonly visible: boolean }) {
  return (
    <span
      style={{
        display: "inline-block",
        width: 2,
        height: "1.15em",
        background: STYLE_TOKENS.ink,
        verticalAlign: "-0.18em",
        marginLeft: 1,
        opacity: visible ? 1 : 0,
      }}
    />
  );
}

// 装飾的な自動レンダリングを行わず、素のプレーンテキストがそのまま貼り付くリアルなメモ帳表現
export function NoteScene({
  firstText,
  secondText,
  pasted,
  pasteFlash,
  caretVisible,
}: {
  readonly firstText: string;
  readonly secondText: string;
  readonly pasted: boolean;
  readonly pasteFlash: number;
  readonly caretVisible: boolean;
}) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "#ffffff",
        color: STYLE_TOKENS.ink,
        padding: "54px 128px",
        boxSizing: "border-box",
        fontFamily: STYLE_TOKENS.fontSans,
        fontSize: 20,
        lineHeight: 2,
      }}
    >
      <div style={{ color: STYLE_TOKENS.inkSubtle, fontSize: 15, marginBottom: 14 }}>
        読書メモ（p.42–43）
      </div>

      <div style={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
        {!pasted ? (
          <Caret visible={caretVisible} />
        ) : (
          <span
            style={{
              background: `rgba(96, 165, 250, ${(pasteFlash * 0.24).toFixed(3)})`,
              borderRadius: 3,
              padding: "2px 0",
            }}
          >
            {`${firstText}\n\n${secondText}`}
            <Caret visible={caretVisible} />
          </span>
        )}
      </div>
    </div>
  );
}
