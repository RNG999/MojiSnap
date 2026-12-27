// LSTM 専用コアで jpn.traineddata を読み込む際、レガシー用パラメータに対する
// 無害な stderr 警告が console.error 経由で拡張機能のエラー一覧に溜まるのを抑止する。
const originalConsoleError = console.error.bind(console);
console.error = (...args) => {
  if (
    typeof args[0] === "string" &&
    args[0].startsWith("Warning: Parameter not found:")
  ) {
    return;
  }
  originalConsoleError(...args);
};

importScripts("../vendor/tesseract/worker.min.js");
