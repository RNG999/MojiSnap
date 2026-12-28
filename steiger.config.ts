import fsd from "@feature-sliced/steiger-plugin";
import { defineConfig } from "steiger";

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // Chrome 拡張は単一ルートのため pages レイヤーを持たない
    rules: {
      "fsd/insignificant-slice": "off",
    },
  },
]);
