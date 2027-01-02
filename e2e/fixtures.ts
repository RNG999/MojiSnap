export interface FixtureCase {
  readonly id: string;
  readonly writingMode: "auto" | "h" | "v";
  readonly rect?: {
    readonly x: number;
    readonly y: number;
    readonly width: number;
    readonly height: number;
  };
  readonly html: string;
}

export const OCR_FIXTURES: readonly FixtureCase[] = [
  {
    id: "vertical",
    writingMode: "v",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:48px;background:#fff;color:#111;font-family:sans-serif;">
      <div style="writing-mode:vertical-rl;font-size:32px;line-height:2;height:360px;">
        <p style="margin:0 0 0 40px;">吾輩は猫である</p>
        <p style="margin:0;">名前はまだ無い</p>
      </div>
    </body></html>`,
  },
  {
    id: "two-column",
    writingMode: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:48px;background:#fff;color:#111;font-family:sans-serif;font-size:28px;line-height:1.8;">
      <div style="display:flex;gap:120px;">
        <div style="width:260px;"><p style="margin:0 0 16px;">左段の一行目</p><p style="margin:0;">左段の二行目</p></div>
        <div style="width:260px;"><p style="margin:0 0 16px;">右段の一行目</p><p style="margin:0;">右段の二行目</p></div>
      </div>
    </body></html>`,
  },
  {
    id: "light-theme",
    writingMode: "auto",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:64px;background:#f5f5f5;color:#111111;font-family:sans-serif;font-size:32px;line-height:1.8;">
      <p style="margin:0;">ダーク背景テスト</p>
    </body></html>`,
  },
  {
    id: "dark-theme",
    writingMode: "auto",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:64px;background:#111111;color:#f5f5f5;font-family:sans-serif;font-size:32px;line-height:1.8;">
      <p style="margin:0;">ダーク背景テスト</p>
    </body></html>`,
  },
  {
    id: "mixed-en-ja",
    writingMode: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:64px;background:#fff;color:#111;font-family:sans-serif;font-size:30px;line-height:1.8;">
      <p style="margin:0;">MojiSnap Local OCR</p>
      <p style="margin:12px 0 0;">日本語テスト</p>
    </body></html>`,
  },
  {
    id: "blank-region",
    writingMode: "auto",
    html: `<!doctype html><html lang="ja"><body style="margin:0;background:#ffffff;width:800px;height:500px;"></body></html>`,
  },
  {
    id: "long-line-cascade",
    writingMode: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:40px 24px;background:#fff;color:#111;font-family:sans-serif;font-size:20px;white-space:nowrap;">
      <p style="margin:0;">これは三十文字を超える長い一行の認識テストであり昇格を確認します</p>
    </body></html>`,
  },
  {
    id: "tight-crop-fallback",
    writingMode: "h",
    rect: { x: 40, y: 40, width: 120, height: 64 },
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:48px;background:#fff;color:#111;font-family:sans-serif;font-size:36px;line-height:1;">
      <span>猫</span>
    </body></html>`,
  },
  {
    id: "secret-alpha",
    writingMode: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:64px;background:#fff;color:#111;font-family:sans-serif;font-size:32px;">
      <p style="margin:0;">機密文書アルファ</p>
    </body></html>`,
  },
  {
    id: "secret-beta",
    writingMode: "h",
    html: `<!doctype html><html lang="ja"><body style="margin:0;padding:64px;background:#fff;color:#111;font-family:sans-serif;font-size:32px;">
      <p style="margin:0;">秘密情報ベータ</p>
    </body></html>`,
  },
];
