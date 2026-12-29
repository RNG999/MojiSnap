import { composeWire, createWire, type Wire } from "../../../shared/model";
import { lineRecognitionWire } from "./cascade";
import {
  ocrPerform,
  type OcrAnswers,
  type OcrOp,
  type ParseqAnswers,
  type ParseqOp,
  type PipelineAnswers,
  type PipelineOp,
} from "./ops";

/** 最小権限エフェクト ParseqOp を外部エフェクト OcrOp へ埋め込む自然な配線 */
const embedParseqWire: Wire<ParseqOp, ParseqAnswers, OcrOp, OcrAnswers> = (op) => ocrPerform(op);

/** RecognizeLineOp を PARSeq カスケード配線 + 埋め込み配線の Kleisli 合成で OcrOp へ落とす */
const recognizeLineToOcrWire = composeWire(lineRecognitionWire, embedParseqWire);

/** PipelineOp（抽象）を OcrOp（外部インターフェース）へ接続する上位配線 */
export const pipelineWire = createWire<PipelineOp, PipelineAnswers, OcrOp, OcrAnswers>({
  DetectDarkBackground: (op) => ocrPerform(op),
  HasVisibleContent: (op) => ocrPerform(op),
  EnsureVocab: (op) => ocrPerform(op),
  DetectLines: (op) => ocrPerform(op),
  RecognizeLine: (op) => recognizeLineToOcrWire(op),
  ReportProgress: (op) => ocrPerform(op),
  YieldFrame: (op) => ocrPerform(op),
  CheckAbort: (op) => ocrPerform(op),
});
