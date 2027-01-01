import { composeWire, createWire, type Wire } from "../../../shared/model";
import { lineRecognitionWire } from "./cascade";
import {
  ocrPerform,
  type OcrOutcomes,
  type OcrOp,
  type ParseqOutcomes,
  type ParseqOp,
  type PipelineOutcomes,
  type PipelineOp,
} from "./ops";

/** 最小権限エフェクト ParseqOp を外部エフェクト OcrOp へ埋め込む自然な配線 */
const embedParseqWire: Wire<ParseqOp, ParseqOutcomes, OcrOp, OcrOutcomes> = (op) => ocrPerform(op);

/** RecognizeLineOp を、PARSeq カスケードの配線と埋め込みの配線を合成して OcrOp へ落とす */
const recognizeLineToOcrWire = composeWire(lineRecognitionWire, embedParseqWire);

/** PipelineOp（抽象）を OcrOp（外部インターフェース）へ接続する上位配線 */
export const pipelineWire = createWire<PipelineOp, PipelineOutcomes, OcrOp, OcrOutcomes>({
  DetectDarkBackground: (op) => ocrPerform(op),
  HasVisibleContent: (op) => ocrPerform(op),
  EnsureVocab: (op) => ocrPerform(op),
  DetectLines: (op) => ocrPerform(op),
  RecognizeLine: (op) => recognizeLineToOcrWire(op),
  ReportProgress: (op) => ocrPerform(op),
  YieldFrame: (op) => ocrPerform(op),
  CheckAbort: (op) => ocrPerform(op),
});
