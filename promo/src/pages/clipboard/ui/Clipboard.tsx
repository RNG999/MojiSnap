import { SAMPLE_CLIPS, SAMPLE_PARAGRAPHS } from "../../../shared/config";
import { just, NOOP } from "../../../shared/lib";
import { ClipboardPanel, Keycap, SamplePassage, SlideLayout } from "../../../shared/ui";

export function ClipboardSlide() {
  return (
    <SlideLayout
      title="ページをまたぐ言葉も、途切れさせない"
      subtitle="選んだ順にひとつへ繋ぎ、読書メモやノートへそのまま貼り付け"
      right={
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <Keycap>Alt</Keycap>
          <span style={{ color: "#a8a29e", fontSize: 12 }}>+</span>
          <Keycap>Shift</Keycap>
          <span style={{ color: "#a8a29e", fontSize: 12 }}>+</span>
          <Keycap>V</Keycap>
        </div>
      }
      overlay={
        <ClipboardPanel
          items={SAMPLE_CLIPS}
          runningJobs={[]}
          copySepId="blank"
          visible
          selectedIds={[SAMPLE_CLIPS[1].id, SAMPLE_CLIPS[2].id]}
          previewId={just(SAMPLE_CLIPS[2].id)}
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
      <SamplePassage
        paragraphs={[SAMPLE_PARAGRAPHS[1], SAMPLE_PARAGRAPHS[2]]}
        pageNumber="43"
        progressRatio={0.36}
        fontSize={27}
        height={510}
        gap={26}
        opacity={0.48}
        padding="84px 0 0 112px"
      />
    </SlideLayout>
  );
}
