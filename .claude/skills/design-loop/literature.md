# 文献の記録

設計の周で読んだ文献。3 段目の最初に読み、7 段目で追記する。
「確かめ方」は、**本文**（PDF を本文テキストにして自分で読んだ）、**取得**（サブエージェントが取得し、引用を原文と照合していない）、**未読**のどれか。

## 権限と純粋さ（lint の土台）

### Saltzer・Schroeder「The Protection of Information in Computer Systems」1975

- 確かめ方：取得。読んだのは I.A.3 節（設計原則）。
- fail-safe defaults：許可で判断し、除外で判断しない。許可方式の誤りは拒否に倒れて気づくが、除外方式の誤りは通ってしまい気づかれない。
- 原則は絶対の規則ではなく警告として使う、という但し書きがある。
- このコードでは：`effect/purity` の許可の一覧。`security/privacy` と `security/xss` のプロパティ名の検査は、型が分からないので禁止の一覧のまま残している。

### Mettler・Wagner・Close「Joe-E: A Security-Oriented Subset of Java」NDSS 2010

- 確かめ方：本文。読んだのは 1〜5.2 節と 6 節の一部。
- 4 節：検査は単純な規則を選び、ファイル単位で行い、プログラム全体の解析と推論を避ける。
- 4.2 節：グローバルから権限を除き、必要な資源は引数で渡す。
- 4.2.1 節：ライブラリは許可した部分集合だけを使える。許可はメンバー単位（`File` は許可し `getParentFile()` は外す）。一覧を作る作業は手間がかかり、誤ると健全性が崩れる。
- 2.1 節：制限されない部分は、全体のレビューが必要な信頼の基盤になる。利点はレビューする量が減ること。
- このコードでは：`effect/purity` のメンバー単位の許可（`navigator.storage`）。エントリーポイントが信頼の基盤に当たる。

### Finifter・Mettler・Swamy・Wagner「Verifiable Functional Purity in Java」CCS 2008

- 確かめ方：本文。読んだのは 1〜6.3 節。
- 3 節：純粋＝副作用がない＋決定的。
- 4.2 節：不変は推移的。外部の状態に作用・観測できるオブジェクトは、見かけが不変でも不変と扱わない。
- 5 節：引数の型がすべて不変なら、そのメソッドは純粋。本体は見ず、シグネチャで判定する。
- 6.1 節：ライブラリは whitelist で、一覧にないフィールドやメソッドを参照するプログラムを拒む。
- 扱っていないこと：関数を渡したときの権限（下の 2 本を読む）。非停止と資源の消費。
- このコードでは：`effect/externaltypes`（純粋な層が書ける型をデータの型に限る）。

### Melicher・Shi・Potanin・Aldrich「A Capability-Based Module System for Authority Control」ECOOP 2017

- 確かめ方：本文。読んだのは 2.2〜2.4 節、4 節の前半（4.2.1 まで）、6 節。未読は 3 節と 4.2.2 以降（形式的な体系と証明）。
- 2.3 節：純粋なモジュールは、資源を持たず、資源のモジュールを import せず、可変の状態を持たない。ただし禁止されるのは状態を**捕捉する**ことで、引数で渡された状態に作用することは許される。
- 4 節：権限が増えるのは、オブジェクトの生成・メソッドの引数・戻り値の 3 つだけ。だからインターフェースの型を調べれば、権限の届く範囲が分かる（4.1 節）。
- 6 節（限界）：資源を包んだ関数を公開すると、型には資源が現れないまま同じ権限が渡る。対策はコードレビューか、effect system との併用。
- このコードでは：`effect/externaltypes` の根拠（4 節）。`react/callbacks` は 6 節の限界への対策で、検査の形そのものは文献になく、抜け道を試して決めた。

### Odersky・Boruch-Gruszecki・Lee・Brachthäuser・Lhoták「Scoped Capabilities for Polymorphic Effects」arXiv 2207.03402

- 確かめ方：本文。読んだのは 1 節の一部と 2.1〜2.4 節。未読は 2.5 節以降（形式的な体系、証明、例）。
- 2.2〜2.3 節：関数が純粋かどうかは、何を捕捉しているかで決まる。戻り値の型や書き方では決まらない。
- 1 節：権限を引数として渡す形にすると、`map` のような高階関数は、渡された関数が純粋なら純粋になる（effect の多相が要らない）。
- このコードでは：純粋な層の関数型の引数を禁止しない理由。「`=> void` の関数型を禁止する」という案には根拠がなかった。

### Maffeis・Mitchell・Taly「Object Capabilities and Isolation of Untrusted JavaScript」IEEE S&P 2010

- **確かめ方**：本文（`pdftotext`）。読んだ節：IV（権限の安全性）、V（権限の体系）。未読：I〜III、VI 以降（JavaScript の部分言語と Cajita への適用）。
- **定義 5**：権限の写像が妥当であるとは、項が 1 歩で行う操作が、その項の権限と新しく作られたものの範囲に収まること。**定義 6**：権限の安全性は「つながりだけがつながりを生む」と「権限は増幅されない」の 2 つ。**定義 9・定理 2**：権限の体系について安全な言語は、権限について安全。**命題 1**：新しいつながりは、項がすでに届く権限どうしの間にしか生まれない。
- **コードとの対応**（私の当てはめ）：`scripts/lint/proofs/Authority.lean` は、ヒープのない特別な場合。権限をひとつも持たない項は、操作を行わず、権限を返さない。文献の体系はヒープと書き換えを扱うが、この証明は扱っていない。

### 模型と実装の対応をどう担保するか（2027-01-01 に本文で確認）

どの文献も、模型と実際の言語・実装の同値は証明していない。主張と向きを明記し、テストで突き合わせ、信頼する部品を列挙している。

- **Maffeis・Mitchell・Taly（上と同じ論文）VI・VII 節**：定義 10（Js）は識別子 `eval`・`Function`・`constructor` を含む項を除く。実行時に決まる名前の読み出し `e1[e2]` は静的に判定できないので、実行時の検査に書き換える。暗黙に読まれる名前の集合 Pnat（`toString`・`valueOf`・`constructor`・`prototype` など）がある。定義 15（Cajita）はグローバル変数・`this`・`e.p`・`e[e]` を禁じ、読み書きを監視関数に通し、許可した名前だけ読める。定理 5 の証明は「監視関数が正しく実装されていると仮定する」と書いている。未読：I〜III、VIII 以降。
- **Politz・Eliopoulos・Guha・Krishnamurthi「ADsafety: Type-Based Verification of JavaScript Sandboxing」USENIX Security 2011**：読んだ節は 3〜6、7.3、8 の定理、9。lint（JSLint）が通す言語を型 `Widget` として書き出す（5 節）。lint と型の対応は主張 1「lint を通るなら型が付く」で、通る例と通らない例のテストで確かめる（5.2 節。向きは片方だけ）。食い違いが実際の lint のバグだった（9 節：引用符つきの `"__nodes__"` を見逃していた）。暗黙の `toString` 呼び出しで実行時の検査を破る例（9 節）。検証できなかった行数を明記（7.3 節：1,800 行中 11 行）。未読：1・2、7.1・7.2、10・11。
- **Bodin ほか「A Trusted Mechanised JavaScript Specification」POPL 2014**：読んだのは 6 節の冒頭、6.1、6.2 の前半、7 節の冒頭。仕様（関係 JSCert）と実行できる解釈器（JSRef）を別に書き、「解釈器が出した結果は仕様で導ける」を証明する（`run_javascript_correct`。逆向きの完全性は未証明）。仕様と規格の対応は「見比べられる近さ」（規格の 1 行が規則 1〜2 個）。解釈器は test262 にかける。信頼する部品を列挙している（Coq、抽出、OCaml、構文解析器、つなぎのコード）。未読：1〜5 節。
- **Guha・Saftoiu・Krishnamurthi「The Essence of JavaScript」ECOOP 2010**：読んだのは 3 節の「Adequacy」。主張 1（脱糖は全域）と主張 2（脱糖と評価が可換）は証明せず、Mozilla のテスト群で 3 つの処理系と出力を比べて確かめる。理由は「JavaScript の評価そのものの定義が別に要るから」。未読：ほかの全部。
- **Bornholt ほか「Using Lightweight Formal Methods to Validate a Key-Value Storage Node in Amazon S3」SOSP 2021**：読んだのは 3 節と 4.1〜4.4。実行できる参照模型を実装と同じ言語で書き、操作の列を性質テストで生成して、実装と模型に同じ操作を流して比べる（「実装の振る舞いは模型が許すもの」の向き）。模型を単体テストの代役にも使い、古くならないようにする。網羅率で、テストが届かない場所を見つける。未読：1・2、5 節以降。
- **取得したが未読**：Devriese・Birkedal・Piessens「Reasoning about Object Capabilities with Logical Relations and Effect Parametricity」EuroS&P 2016。**取得できなかった**：Bierman・Abadi・Torgersen「Understanding TypeScript」ECOOP 2014。

## 画面（TEA）

### Elm の公式ガイド（architecture、buttons）と `elm/html` 1.0.0 のソース（`Html.elm`、`Html/Events.elm`）

- 確かめ方：取得。
- `view : Model -> Html Msg`。view は送る関数を受け取らず、メッセージを値として置く（`onClick : msg -> Attribute msg`、`onInput : (String -> msg) -> Attribute msg`）。送るのはランタイム。
- `Html.map : (a -> msg) -> Html a -> Html msg`。
- `stopPropagation` と `preventDefault` は呼ばず、真偽値で宣言する（`stopPropagationOn`、`preventDefaultOn`、`custom`）。
- このコードでは：部品に印つきの `dispatch` を 1 つ渡す設計は、Elm のランタイムの役目の一部を部品に持たせるもので、Elm と同じ形ではない。

## 型の設計（`algebra/sumstate`）

### Harper「Boolean Blindness」、King「Parse, don't validate」、Fowler「FlagArgument」、Minsky「Effective ML Revisited」

- 確かめ方：取得。Minsky「OCaml for the Masses」は取得できず未読。
- どれも、排他的な状態を表す boolean と独立した boolean を機械的に見分ける基準を示していない。
- このコードでは：`algebra/sumstate` は発見的な検査。boolean が 2 つ以上ある型をすべて報告し、独立なものを toml に理由つきで書く。

## Spivak「Poly: An abundant categorical setting for mode-dependent dynamics」（arXiv:2005.01894v2、2020）

- **確かめ方**：本文（`pdftotext`）。読んだ節：2.2、3.1〜3.3。未読：2.1、2.3〜2.5（単項圏の構造、余モノイド）、1 節の大半。
- **2.2 節**：多項式の射は「位置を前に送る関数」と「方向を後ろに送る関数」の組。射は自然変換なので、合成は結合的で恒等射がある。例 2.4：対 `(A, B)` から `(A′, B′)` へのレンズは `A → A′` と `A × B′ → B` の組で、単項式 `By^A` の射と同じもの。**満たすべき法則は付いていない。**
- **3.1 節**：命題 3.1。入力 `A`・出力 `B` の Moore 機械は、射 `Sy^S → By^A` と同じもの。
- **3.3 節**：例 3.4。配線図は、インターフェースの積から外側のインターフェースへの射。例 3.5 は、位置（状態）によってつなぎ先が変わる配線。
- **コードとの対応**（私の当てはめ。文献は画面を扱っていない）：TEA のプログラムは `Model y^Model → View y^Msg`。部品のインターフェースは `Props y^Own`。部品を親につなぐ配線は、`show: State → Props` と `send: State × Own → Msg` の組。

## Libkind・Spivak「Pattern runs on matter」（EPTCS 429、2025）追記

- **読んだ節**：2.2、3.1〜3.2、4.2。未読：2.1 の補題の証明、付録、4.1・4.3・4.4。
- **命題 2.10**：任意の多項式の射 `f` について、`𝔪f` はモノイドの射（＝モナドの射）。**定理 2.11**：自由モナドは忘却の左随伴。つまり、操作からモナド `q` への射は、モナドの射にただ 1 通りに延びる。**前提は `q` がモノイド（法則を満たすモナド）であること。**
- **コードとの対応**：`Wire`・`substFree` はこの延長。行き先が法則を満たさない（Promise は入れ子を勝手につぶす）と前提が外れるので、`NonPromise` で除いている。

## 自分で確かめたこと（文献にないもの）

- **印つきの関数型は、嘘をつく型述語で偽造できる。** `((msg: M) => void) & { readonly [brand]: true }`（`brand` は export しない `unique symbol`）に対して 8 通りを型検査に当てた。ただの代入、自作のシンボルや文字列キー、`satisfies`、戻り値の型の宣言、総称関数、`unknown` からの絞り込みは型エラー。`(x): x is Send<M> => true` だけが通った。
- **`react/callbacks` の抜け道。** `dispatch` の付け替え、部品を関数として呼ぶ、メッセージに関数を入れる、の 3 つは最初の実装で通り、ふさいだ。内側の関数の引数を `dispatch` と名付ける書き方は、名前で判定している限りふさげない。
- **部品が呼べるのはイベントの処理中だけ、の検査（`react/callbacks`）。** 抜け道を 21 通り当てた。18 通りは最初から止まり、動的な添字（`props[k]`）、`Object.values(props)`、残余引数の 3 通りは通ったのでふさいだ。3 つとも props の中身を名前を書かずに取り出す経路。試した範囲の外は未確認。
- **既存の部品は、コールバックをイベントの処理中にしか呼んでいなかった。** 検査を入れる前から違反は 0 件。
- **総称の部品は、使う側で型引数を書く必要がある**（`<ToastStack<ContentMsg>`）。書かないとメッセージの `kind` が `string` に広がる。`NoInfer` で推論を `dispatch` に限っても同じエラーが残った（TypeScript 7.1。原因は未調査）。
- **TypeScript の総称は、実行時にメッセージの中身を覗くことを止めない。** 部品が `typeof` と `in` でメッセージを調べて送るのをやめる変異は、型検査を通った。`ToastStack.pbt.ts` の法則（メッセージを写してから渡しても、送ったあとで写しても同じ）はこの変異で落ちる。型だけでは「渡されたメッセージをそのまま送る」は保証されない。
- **JSX は、要素にメッセージの型を持たせられない。** 自前の木 `Html<Msg>` を作る関数 `h` を JSX の変換先にして型検査に当てた。JSX で書いた要素の型は常に `JSX.Element` の 1 つで、`Html<M>` に代入できず、違う型のメッセージも止まらなかった。関数呼び出し（`h("div", { onClick: msg })`）なら型は保たれるが、子の間でメッセージの型の推論が合わず、型引数を書く必要があった。
- **部品は関数として呼んでテストできる。** フックを使わないので、`ToastStack(props)` を呼び、返った要素の木をたどってハンドラを起動できる。`dispatch` は、記録するだけの `update` で `startProgram` を起動すれば本物が得られる（差し替えもキャストも不要）。スタイルの読み込みには `vitest.config.ts` に `vanillaExtractPlugin()` が要る。
- **入っている TypeScript 7 のパッケージは、コンパイラの API を公開していない**（公開しているのはバージョン情報と `tsc`）。型検査の情報を lint から読むには別のパッケージが要る。

- **宣言にないフィールドの関数は、純粋な層から `as` なしで呼べた**（`scripts/lint/proofs/Authority/EachAssumptionIsNeeded.lean` の反例が指した場所を、background のプログラムに書いて確認）。型検査も lint も通った経路は 9 つ：`typeof x === "function"`、関数の型の型述語、総称の型述語に関数の型を型引数で渡す、メソッド形式の宣言（引数の比較が緩い）、`x.constructor.constructor("…")()`、`Object.create`、`Object.getOwnPropertyDescriptor`、`Array.isArray`（中身が `any[]` になる）、型引数のない `new Map()`。`effect/callable` でふさいだ。標準ライブラリが `any` を返す場所はほかにもありうる（数え上げなので、漏れは残る）。
- **型引数を書かない `perform(値)` は、関数を持つ型でも型検査を通る**が、操作の型が土台の型に推論されるので、handler を本当の型で書くと型エラーになる（確認）。`effect/inferred` で型引数を必須にした。

- **暗黙の呼び出しは、純粋な層で止まらない**（ADsafety 9 節の例を、background のプログラムに書いて確認）。`` `${x}` ``、`String(x)`、`x + ""`、`JSON.stringify(x)`、`{ ...x }` は型検査も lint も通る。答えが `toString`・`toJSON`・getter を持つ値なら、純粋な層がそれと知らずに関数を走らせる。`x == 1` は oxlint（`eqeqeq`）が止める。引用符つき・計算された名前の `constructor`（`x["constructor"]`、分割代入）は `effect/callable` が止める。実行時に作った名前での読み出しは、型が `unknown` になるので呼べない。
- **型引数を書かずに推論させる総称の型述語は、型検査を通る**（`isLike = <T,>(x: unknown, _like: T): x is T => true` に自分で作った関数を渡すと、`x` が呼べる型になる。実行して隠れた関数が走ることを確認）。型述語の本体を TypeScript は検査しない。`effect/callable` は、関数型を入れられる型引数についての型述語を禁じる（`extends string` などの制約があれば許す）。
- **経路の表**（`scripts/lint/proofs/routes.json`、45 通り）。ADsafety 5.2 節の「通る例・通らない例で lint と仕様を突き合わせる」に当たる。`meta/routes` が、表と、型検査・自作 lint・oxlint の実際の報告と、型を消して実行した結果を毎回比べる。止め手のない 11 通り（文字列への変換、`JSON.stringify`、getter）は `open` と印をつけてある。
- **結果（outcome）を境界で写す**（Cajita の監視関数、ADsafe の `string_check` と同じ考え方）。`interpret` は handler の結果を `copyAsData`（`src/shared/model/data.ts`）で写してからプログラムに渡す。写しはプリミティブ・配列・素のオブジェクトだけでできていて、それ以外（関数、クラスのインスタンス、`Map`、`Date`、型つき配列）を含む答えは断る。経路の表の 45 通りすべてで、写しの上では隠れた関数が走らない（`scripts/lint/shared/routes.test.mjs`）。Lean 側は `pure_layer_has_no_authority_over_copied_answers`（handler についての仮定なし）。写しの時間は、行 500 個の答えで 2.6 ms、ほかは 0.1 ms 以下（手元で測定）。
- **模型と実装の突き合わせ**（JSCert 6 節の「関係＋実行できる解釈器＋一致の証明」と、λJS・S3 の「同じ入力を流して比べる」）。`Authority.evaluate` が関係 `Evaluates` に従うことを証明し（`evaluate_sound`）、テストのたびに模型のプログラム（`lake exe conformance`）が深さ 3 までの全項と選んだ項の実行結果 305 件を出し、`scripts/lint/shared/conformance.test.mjs` が同じ項を本物の `bind`・`perform`・`pure` で書き、`interpret` で実行して比べる。テストには Lean が要る（`mise install`）。
- **Effect の値は組み立てた時点で純粋な部分が走る**（突き合わせで分かった）。`bind(left, () => …)` の外で右側のプログラムを先に作ると、その中の直接の呼び出しは左側の操作より先に起きる。純粋な層は capability を名指しできないので実害はないが、項を TypeScript に書き写すときは、右側を続きの中で作る必要がある。
- **メッセージも境界で写す**。`startProgram` の `dispatch` は `update` に `copyAsData` の写しを渡す。`relayDispatch` は写さない：配線の `send` は包むだけ（react/wired）なので、包んだものが `dispatch` で写る。`relayDispatch` は view（純粋な層）が呼ぶので `shared/api` には置けない。データでないものを含むメッセージは例外になる。Lean 側は `a_step_has_no_authority_over_copied_messages`（模型がきれいなら、何が送られても次の模型とコマンドはきれい）。写していないのは、entrypoint や view が純粋な関数を直接呼ぶときの引数（検査関数に渡す生の値、view のイベント）。

## 中断と後始末

### Ahman・Bauer「Runners in Action」ESOP 2020（arXiv:1910.11629v2）

- **確かめ方**：本文（`pdftotext`）。読んだ節：2.2、3.1、3.2、4.3 の `TyUser-Run` の説明、4.4、5 節の定理 7 とその前後。未読：1 節の後半、2.1、4.1〜4.2、5 節の前半（意味論の組み立て）、6 節以降（例、実装、関連研究）。
- **2.2 節**：定義 2・命題 3。モナド `T` についての runner は、操作ごとの co-operation `A → T B`。自由モナドからの `T` へのモナド射と 1 対 1 に対応する。継続は末尾で 1 回だけ使われる。
- **3.1 節**：runner 側の失敗は 2 種類。**例外**（`raise`）は user code が受け取れる。**合図**（`kill`）は受け取れず、状態を捨てる。前者は状態の理論との余積、後者はテンソル。
- **3.2 節**：`using R @ V run M finally { return x @ c ↦ N, raise e @ c ↦ Ne, kill s ↦ Ns }`。co-operation が合図を送ると、user code の残りは飛ばされ、`kill` の節へ進む。操作の型を `A → B + E` に変えて例外を手で書く形も、同じ節で挙げている（毎回の場合分けが要る）。
- **4.3 節**：`TyUser-Run` は、`finally` が起こりうる例外と合図を**すべて**受けることを求める。
- **定理 7**：型の付いた `run` は finalisation を通る（計算木のどの枝も `finally` の節で終わる）。ただし外側の runner が合図を送る場合を除く。
- **コードとの対応**（私の当てはめ）：handler の拒否が合図。`Result` を返す操作は「例外を手で書く形」。`runCmdPrograms` の `whenKilled` が `kill` の節で、コマンドの種類すべてについて表（`createWire`）で書く。`return` の節は、プログラムが返すメッセージそのもの。後始末のプログラムが止められた場合は、論文の「外側の runner の合図」に当たり、何もしない。**文献にない部分**：論文の合図は型に現れる（`S`）が、このコードの合図は文字列 1 種類で、どの handler が送りうるかは型に出ない。論文の runner は状態を `finally` に渡すが、このコードの handler の状態（環境の中の `Map` など）は渡さない。

### 自分で確かめたこと

- **handler が拒否すると、offscreen のジョブは終わらなかった**（変更前。本物の `updateOffscreen`・`offscreenCmdProgram`・`runCmdPrograms` に、`CropImage` が拒否する handler を当てて確認）。実行されたのは `CropImage` だけで、`ReleaseJob` も `Reply` も出ず、状態は `running` のまま、待ち行列の次のジョブは始まらず、拒否は誰にも拾われなかった。変更後は同じ場面で、解放・エラーの返事・次のジョブの開始まで進む（`src/app/model/offscreen/program.test.ts`）。
- **`algebra/throw` は `Promise.reject` を見ていなかった。** `throw` の文だけを数えていたので、handler の `Promise.reject(…)` 2 か所と、`new Promise((resolve, reject) => …)` 1 か所は、例外の表に載らないまま通っていた。どちらも `reject` として数える形にした。関数を変数で渡す `new Promise(executor)` は中を見られないので、拒否するものとして数える。`async` 関数の中の `throw` は従来どおり `throw` として数えられる。**ふさいでいない経路**：拒否する Promise を返す外部の API を `await` せずにそのまま返す書き方。
- **`interpret` の戻り値を `Result` に変える案は採らなかった。** テストと lint の見本で 60 か所あまりが `interpret` を呼び、handler の中で `interpret` を入れ子に呼ぶテスト（`RecognizeLine: (op) => interpret(pipelineWire(op), …)`）は、結果をそのまま操作の結果として返している。Lean の模型との突き合わせも `interpret` の戻り値を比べる。`settle(() => interpret(…))` で同じ型が得られるので、実行する 2 か所（`runCmdPrograms`、`recognizeNdlOcr`）で包む形にした。`interpret` を呼べるファイルは `effect/interpreter` が 2 つに限っている。

## handler（継続を 1 回・末尾以外で使う）

### Plotkin・Pretnar「Handling Algebraic Effects」LMCS 2013（arXiv:1312.1399）追記

- **読んだ節**：1 節（1.1〜1.3）、3.3〜3.6。以前に読んだのは 2.1、4.2 の末尾、4.3 のあと。未読：2.2〜2.5、3.1〜3.2、4.1、5〜7 節。
- **1.2 節**：`M handled with {raise_e ↦ N_e} to x. N(x)`。handler の節は新しいモデルを与え、処理の適用は自由モデルからの準同型で、返り値は `N` に送られる。**自由モデルから出る準同型はすべてこの形**なので、代数的にはこれが最も一般の処理構文。
- **1.3 節**：等式のある理論では、どの解釈もモデルになるとは限らない（handler が正しいとは限らず、判定できないこともある）。
- **3.3・3.4 節**：引数を持ち回る handler（出力の打ち切り、timeout）。**3.5 節**：例外で巻き戻す handler。
- **コードとの対応**：`handle(program, onReturn, clauses)` が 1.2 節の構文。`bind` と `substFree` は、節が `resume` を末尾で 1 回呼ぶ場合。このコードの signature には等式がないので、どの節の表もモデルになる。

### Yang・Paviotti・Wu・van den Berg・Schrijvers「Structured Handling of Scoped Effects」ESOP 2022（arXiv:2201.10287）

- **確かめ方**：本文。読んだ節：1、2.1〜2.2、4.1 の末尾。未読：2.3 以降の大半、3 節、4.2〜、5 節（融合則）。
- **2.1 節**：`catch` を操作にすると、`bind` との関係（`(catch r p) >>= k = catch (r >>= k) (p >>= k)`）が望む意味にならないので、代数的でない。**2.2 節**：`catch` を handler で書くと、範囲の構文と意味が 1 つになり、あとから別の意味に差し替えられない。
- **4.1 節の末尾**：範囲を持つ操作は、操作の中にプログラムを入れる（signature が再帰する）形で代数的な操作として模倣できるが、意味論が複雑になる。
- **このコードでは**：操作はデータだけ（lint）なので、操作の中にプログラムは入れない。範囲は handler を適用する場所で書く（`abortsAsError(…)`）。`catch` の意味を差し替える必要は、いまのところない。

### ほかに読んだもの（対応づけだけで、実装には使っていない）

- **Katsumata・Rivas・Uustalu「Interaction Laws of Monads and Comonads」（arXiv:1912.13477）**：読んだのは要旨、1 節の冒頭、4 節の runner の定義と見出し、R-residual runner の定義。runner は、状態モナドへのモナド射・余代数と同じもの。`T X × Y → R(X × Y)` は、`R` を Promise、`Y` を環境とした `interpret` の形（私の当てはめ）。未読：2〜3 節、5〜6 節。
- **Ahman・Pretnar「Asynchronous Effects」追記**：2.2〜2.4 節（外から来る割り込み `↓ op` は計算の内側へ伝わり、`promise (op x ↦ M)` で受ける）、3.2 節の一部（割り込み handler は数学的には代数的な操作）、5.3 節の一部（取り消した計算は止まるだけで捨てられない）。
- **van den Berg・Schrijvers「A Framework for Higher-Order Effects & Handlers」（arXiv:2302.01415）**：要旨、1 節、4.6 節の冒頭（`bracket` は既存のどの高階の効果にも当てはまらず、別の自由モナドを定義している）。未読：2〜3 節、4.1〜4.5、5 節以降。
- **取得したが未読**：Bauer「What is algebraic about algebraic effects and handlers?」（arXiv:1807.05923）。**取得できていない**：Wu・Schrijvers・Hinze「Effect Handlers in Scope」、Bach Poulsen・van der Rest「Hefty Algebras」。

### 自分で確かめたこと

- **いまの `Effect` の上で、継続を 0 回・複数回呼ぶ handler が `as` なしで書ける。** 結果が `never` の操作（`Abort`）の節は `resume` を呼ばずに終わり、後ろの操作は実行されない。`resume` を 2 回呼ぶ節は、`Effect.gen` で書いたプログラムでも両方の続きをたどる（do 記法が本体を再実行するのは、このため）。別の種類の結果で `resume` を呼ぶと型エラー。法則は `src/shared/model/effect.pbt.ts`。
- **`.unpack` を `effect.ts` の外で使うと `effect/encapsulation` が止める。** handler は `fold` の上に書いて `effect.ts` に置く。
- **中断の判定を runner から配線へ移すと、例外の表が 4 つ消えた。** `CheckAbort` は runner の操作ではなくなり、配線が `ReadCancelled`・`ReadNow` を読んで `Abort` を出す。runner の `Promise.reject` 2 か所、`throw` の投げ直し、`Error.name` への代入がなくなり、`algebra/throw`（2 種）・`effect/purity`・`algebra/immutability` の例外が陳腐化として検出された。中断のテストは、環境を作らずに純粋な層で書ける（`src/features/ocr/model/pipeline.test.ts`）。
- **`handle` という名前は、`effect/inferred` が「規則の知っている名前」として扱う。** 同じ名前の変数（`opfs.ts` のファイルハンドル）が「呼ばずに持ち回している」と報告されたので、変数の名前を変えた。
- **`Lean` の模型には `handle` に当たる項がない。** 突き合わせ（`conformance`）は通るが、模型が扱うのは `bind`・`perform`・`pure` までで、節が継続を捨てる・複製する場合は模型の外。

## 後始末を handler で書く

新しく読んだ文献はない。Ahman・Bauer 3.2 節（`finally` の `return`・`raise`・`kill` の 3 つの節）と Plotkin・Pretnar 1.2 節を、すでに読んだ範囲で当てはめた。

- **当てはめ**（私のもの）：offscreen のジョブの本体は、途中で終えるとき `EndJob`（結果は `never`）を出す。`finishingJob` は、本体の `return` と `EndJob` を同じ `finishJob`（解放・返事・`JobFinished`）へ送る handler。`return` の節と `raise` の節が同じ、という `finally`。`kill` の節は、これまでどおり `offscreenKilledProgram`（runner の側）。
- **自分で確かめたこと**
  - **本体がどこで終わっても、解放と返事は 1 回ずつ、最後に出る。** 任意の手順の列（途中に `EndJob` が何個あってもよい）で確かめた（`src/app/model/offscreen/program.pbt.ts`）。
  - **外側の節が継続を 2 回呼ぶと、後始末は枝ごとに 1 回走る**（合計 2 回。`src/shared/model/effect.test.ts`）。「ちょうど 1 回」が成り立つのは、外側に継続を複製する handler がない間だけ。いまのコードに、継続を複数回呼ぶ handler はない。これを禁止する lint はない。
  - **一部の操作だけを名指しして、残りをそのまま先へ送る `handle` は、型アサーションなしでは書けなかった。** `Clauses<Pick<E, H>, …>` を `op.kind` で引くところで型エラー（TS2536）。節の表は全操作を並べる形のまま。
- **読んでいない**：継続を複数回呼ぶ handler と後始末の関係を直接扱う文献（見当は Leijen の技術報告だが、取得元がこの環境で許可されていない）。

## 継続を高々 1 回にする lint と、模型の `handle`

新しく読んだ文献はない。どちらも、すでに読んだ範囲（Plotkin・Pretnar 1.2 節、Maffeis ほかの定義 5）に当てはめた私の設計で、性質は自分で確かめた。

- **`effect/resume`**：`handle` の節は、`forwarded()` か、その場に書いた関数。関数の第 2 引数（`resume`）は、本体に高々 1 回、呼び出しとして現れる。ループの中と、`bind` の継続でない関数の中は不可。節の表は、その場に書いたオブジェクト（スプレッドなし）。
  - **ふさいだ例**（ルールのテストにある）：2 回呼ぶ、`bind(wire(op), resume)` のように渡す、`.call` や配列経由、5 種類のループ、`items.map((x) => resume(x))`、関数宣言の中、分割代入や残余引数で受ける、表を変数やスプレッドで渡す。
  - **ふさいでいない例**：`resume` が返したプログラム自体を 2 回つなぐ書き方（`const rest = resume(x); bind(rest, () => rest)`）。`resume` は 1 回しか呼ばないので通る。`handle` を別名で呼ぶ経路は `effect/inferred` 頼み。
- **模型**：項を 2 つ足した。`endWith`（結果のない操作。続きは走らない）と `handle body onReturn onEnd`。評価の結果は「返った」か「終わった」のどちらか。
  - **証明したこと**：`pure_layer_has_no_authority` は、どちらの結果でも値が capability を持たず、出来事はすべて handler 経由、と言う。節のコードも「capability を名指ししない」の対象（`ambient_authority_in_a_clause_acts` が、その仮定が要ることを示す）。`nothing_runs_after_an_end` は、終わったあとの操作が handler に届かない例。
  - **実物との突き合わせ**：895 本（うち `handle` を含むもの 378、終わるもの 283、拒否で止まるもの 108）を、本物の `handle`・`forwarded`・`interpret` で走らせて、出来事・値・「返った／終わった」が一致。
  - **模型にないもの**：再開したあとに何かする節。複数回再開する節（lint で禁止）。handler の拒否。`handle` の列挙は、本体が深さ 2 まで、続きは 5 種類に限っている（全部の組は 38 万本になるため）。

## `handle` を 1 つにする（節のない種類は、そのまま先へ送る）

新しく読んだ文献はない。自分で確かめたこと：

- **型アサーションなしでは書けない。** 試した形は 3 つ。`Clauses<Pick<E, H>, …>` を `op.kind` で引く（TS2536）。`forwarded()` を `OnOp<E, …>` として使う（TS2352。`unknown` を挟む二重のアサーションが要る）。型述語で種類を絞る（`soundness/predicates` が禁止）。総称の種類 `K` を実行時の値で `H` 側か残り側かに絞る手段が TypeScript にない。
- **採った形**：`handle<E, H, F, A, B>`。節は `H` の種類だけ。`F extends Omit<E, H>` が「節のない種類は F にある」を言う。中では節を `Map` に入れ、引いた結果に 1 か所だけ型を付ける（`algebra/casts` の例外。`match.ts` が kind から handler を引く箇所と同じ理由）。以前の「全部の種類に節を書く」形は `H` が全部の種類の場合、`bind` は `H` が `never` の場合。
- **型を付けた 1 か所を何が支えているか**：`effect.test.ts`（節のない種類が先へ送られ、その続きも処理される。`toString` という種類をオブジェクトのメソッドと取り違えない）、`effect.pbt.ts` の法則、模型との突き合わせ 895 本（`handle` を書く側が `Ask` の節を書かない形に変えた）。
- **型で守れていない使い方**：節の表を変数で渡して余分な種類の節を混ぜる書き方は、`effect/resume` が「表はその場に書く」で止める。`@ts-expect-error` を置けないので、`F` に残りの種類が欠けていると型エラーになること自体はテストにしていない（試し書きでは型エラーになった）。
- **`forwarded` は公開をやめた。** `effect/resume` は「節はその場に書いた関数」だけを見る。

## OCR の失敗に種類を付ける

- `RecognizeText` の結果を `Result<string, OcrFailure>` にした（`cancelled`・`timedOut`・`failed`）。時間切れの文言は、返事を作る offscreen の側へ移した。
- **自分で確かめたこと**：`effect/unused` は、`{ kind: reason }` のように種類を変数から組み立てると「その variant を作る場所がない」と報告する。対応表で 1 つずつ書く。
- `finishingJob` の export をやめ、性質テストは本物の `offscreenCmdProgram` に台本（取り消しの読み取り、各手順の結果）を与える形にした：解放と返事が 1 回ずつ最後に出ること、返事が `cancelled` になる条件。

## 型検査が拒否することをテストにする、ほか（PR #71 のあとの周）

新しく読んだ文献はない。自分で確かめたこと：

- **`handle` の型引数は、呼び出し側で書く。** 推論に任せる形（節の型を `{ [K in H]: … }` にすると `H` は節のキーから推論される）は型検査を通るが、`effect/inferred` が「操作の型を推論で受け取っている。書き出すこと」と止める。意図された決まりなので、5 個の型引数はそのまま。
- **型エラーになることのテスト**：`scripts/lint/shared/refusals.mjs` が、コード片をプロジェクトの設定で型検査にかけ、エラーコードを返す（`meta/routes` と同じやり方）。`refusals.test.mjs` に `handle` の使い方 10 例：健全な 2 例はエラーなし、不健全な 8 例はそれぞれ決まったコード（残りの種類が `F` にない TS2344、名指しした種類の節がない TS2741、名指ししていない種類の節 TS2353、別の種類の結果で再開 TS2345、結果のない操作を再開 TS2345、`F` にない操作を出す TS2322）。`@ts-expect-error` を置けない決まりの代わり。
- **`effect/resume` の抜け道を 1 つふさいだ。** `resume(…)` が返すプログラムは、関数の戻り値か、`bind` の第 1 引数か、その位置にある条件式の枝に限る。変数に入れる、ほかの関数に渡す、配列に入れる、条件式の条件に使う、はどれも報告する。**ふさいでいない例**：`bind(resume(x), (r) => …)` の継続の中で、外側の操作をもう一度出して同じ処理をやり直す書き方（`resume` は 1 回しか現れない）。
- **`OcrFailure` の `failed` は文字列のまま**にした。失敗の文言を読んで分岐する箇所を `src` 全体で探すと 3 つ：Chrome の API のエラー文言 2 つ（外部の文言なので読むしかない）と、`opfs.ts` が自分で投げた「整合性」の文言。後者だけ直した：取得 1 回の失敗に種類（`timedOut`・`corrupted`・`unreachable`）を付け、文言は種類から作る。`failed` の中身を読む箇所はないので、種類を増やす理由がない。

## `effect/resume` の抜け道探しと、取得処理の書き直し（PR #71 のあとの周）

新しく読んだ文献はない。自分で確かめたこと：

- **前の周に「ふさいでいない」と書いた書き方は、抜け道ではなかった。** 節がプログラムの続きに届く手段は `resume` だけで、`bind(resume(x), …)` の継続の中から続きをもう一度走らせる方法はない（操作を出し直しても、外側の F へ行くだけ）。
- **`src` に試し書きを置いて、節に続きを 2 回走らせる書き方を 6 通り試した。すべて止まる。** 別名で import（`import { handle as h }`：import の改名を禁じる規則）、`const kept = handle`（別名の禁止と `effect/inferred`）、`handle.call(…)`（`effect/inferred`、`algebra/casts`、呼び出せる型を型引数に渡す禁止）、`resume` を補助関数へ渡す（`effect/resume`）、第 3 引数の既定値に `resume`（`effect/resume`）、`arguments[1]`（`effect/purity`）。破れなかったことは証明ではない。試したのはこの 6 つ。
- **`opfs.ts` の取得処理**：取得元 1 つの試行を `Result<ArrayBuffer, DownloadFailure>` を返す関数にし、取得元の列は再帰でたどる。`let` が 3 つ（ハッシュの 16 進、読み込み済みのバイト数、最後の失敗）と、途中の `throw` 5 つがなくなり、`algebra/immutability` の `let` の例外が陳腐化として検出された。残る `throw` は 2 つ（不正なファイル名、全部の取得元が失敗したとき）。
- **書き直しの前後で同じテストを走らせた。** 新しく書いた 14 件のうち 13 件は前の実装でも通る。違いは 1 つ：失敗した取得元の書きかけファイルを消す回数が、2 回から 1 回になった（結果は同じ）。

## 取得の失敗を値で返す（PR #72 のあとの周）

新しく読んだ文献はない。自分で確かめたこと：

- **前の周の「`Result` に揃えても `catch` は減らない」は、見送りの理由にならなかった。** 数えるべきは `catch` の数ではなく、見込んだ失敗と見込んでいない失敗が型で分かれるかどうか。`Promise` の拒否には型が付かないので、`loadOpfsBytes` の戻り値 `Promise<ArrayBuffer>` は失敗することも種類も言わず、`opfs.ts` の中で付けた種類は投げた時点で文言になっていた。
- **いまの分担**：見込んだ失敗（どの取得元からも取れない）は `Result<_, AssetFailure>` で `opfs.ts` → `vocab.ts`・`session.ts` → `deim.ts`・`parseq.ts` → handler → `OcrFailure` → 返信の文言、と値のまま届く。見込んでいない拒否（ブラウザ・ONNX Runtime）は handler の `step` が 1 か所で `failed` に変える。`throw` は 3 つから 1 つ（不正なファイル名。設定の誤り）になり、`vocab.ts` の `throw` の例外は陳腐化として検出された。
- **効果のシグネチャから届く型に `Extract` は書けない**（`effect/externaltypes` が止める）。`OcrFailure` から部分を切り出すのではなく、小さい型（`AssetFailure`、`OcrStepFailure`）を先に定義して和にする。
- **`end.ok || end.error.kind === …` では判別できない。** `||` の右側で `end` は絞られても、式全体の結果の型は絞られない。`if (end.ok) return end;` と分けて書く。
- **動作の違い**：語彙ファイルを取得できなかったとき、キャッシュの削除と取り直しをしなくなった（前は解析の失敗と同じ扱いで、消してもう一度取りに行っていた。取れていないので消すものがない）。文言は同じ。

## do 記法（`Effect.gen`）は何であるか

### 定式化（自分のもの）

- **式**：木 `t`（節＝ブロックが yield するプログラム、枝＝その結果）と、それを歩くブロックについて `gen(walk(t)) = writtenWithBind(t)`（`writtenWithBind` は節ごとに `bind` でつなぐ）。ジェネレーターに触れずに `gen` を言い切る。
- **ジェネレーターは木ではなく、1 回しか進められない機械。** 木は機械から展開して得る。「いまどこか」の持ち方は、結果の履歴（毎回再実行）でも機械そのものでもよく、本体が純粋なら同じ木になる。
- **遅さは展開の 1 歩の費用。** 履歴で持つと 1 歩が履歴の長さに比例する。再帰が遅かったのはその特殊な場合で、再帰に固有ではなかった（再帰だけを止める lint は対症療法だった）。

### 自分で確かめたこと

- **証明（`scripts/lint/proofs/Notation`、公理は `propext`・`Quot.sound`）**：`replay_of_a_tree_shows_the_tree`、`unfoldByReplay_eq_unfold`、`unfold_eq_of_steps_alike`。**模型にないもの**：ジェネレーターが 1 回しか進められないこと（2 度目に再実行へ戻る仕組みが正しいことは証明していない）、`bind` での畳み込み。
- **性質テスト（`src/shared/model/effect.gen.pbt.ts`）**：ランダムな木 1000 本、継続を 2 回呼ぶ・先に呼んで後で見る順序を混ぜて、上の式が成り立つ。`gen` を「2 度目も再実行に戻らない」ように壊すと、このテストと `effect.pbt.ts` の 2 件が落ちる。
- **計測（2027-01-02）**：以前の `gen` は自己再帰・相互再帰とも 1000 段で約 1.7 秒、2000 段でスタックあふれ、yield が 2000 個のブロックで 835 ms。いまの `gen` は再帰 1000 段で約 200 ms（`bind` で書いた再帰と同じ）、ブロック 2 万個で 24 ms。
- **継続が 2 回呼ばれる場面は実際にある。** 全テストで記録すると 2465 か所。大半は法則のテストだが、同じプログラムの値を 2 度走らせる普通のテストにもある。
- **`bind` で書いた再帰そのものも段数の 2 乗**（左に重なった `bind`。`effect.ts` の冒頭に Kiselyov・Ishii 2.6 節として記載済み）。今回は触っていない。

### Koppel・Scherer・Solar-Lezama「Capturing the Future by Replaying the Past」ICFP 2018（arXiv:1710.10385v2）

- **確かめ方**：本文。読んだのは要旨、1 節、6 節（6.1〜6.3）。未読：2〜5 節、7 節、付録。
- **1 節**：再実行される計算は副作用を持てない。メモ化は例外で、再実行を安くする。
- **6.2 節（Direct Returns）**：継続が最初に呼ばれたときは値をそのまま返し、2 度目からは再実行する。**6.3 節**：観測できないメモ化は再実行と両立する。
- **このコードでは**：考え方は同じだが、論文は例外と状態の上、こちらはジェネレーターの上（当てはめは私のもの）。正しさの根拠には使っていない。根拠は上の証明とテスト。

## `bind` の費用は、重なり方に依らないか

### 定式化（自分のもの）

- **式**：継続は区切り（`a → Effect b`）の列で、列が表すのは区切りを順につないだもの。列をつなぐことは、表すものをつなぐこと。したがって `bind` をどう重ねても、表す木は同じ（結合則）で、**1 手を進める費用も同じ**。
- **予言**：左に重ねた `bind` n 個の実行は n に比例する。

### 自分で確かめたこと（2027-01-02）

- **計測**：左に重ねた `bind`（再帰・ループ・`handle` 越し・`Effect.gen` の再帰）は、前は 1000 個で約 185 ms、2000 個で約 770 ms、4000 個で約 3.4 秒、8000 個でスタックあふれ。いまは 2000 個で 7〜16 ms、10 万個で 367 ms、100 万個で 3.7 秒。右に重ねたものと長いブロックは変わらない。
- **区切りの向きを直す処理を再帰で書くと、スタックの限界が前より浅くなった**（4000 個であふれた）。ループにして解いた。型は、途中の型を包んだ値（`Unapplied`）を回すことで保てた。
- **列の型が、つなぎ方の誤りを止める。** 区切りを落とす・順を入れ替える・向きを直し損ねる書き換えは、型検査を通らない（結果の型が合わない）。性質テストで落とせる壊し方は見つけられなかった。
- **性質テスト（`src/shared/model/effect.bind.pbt.ts`）**：ランダムな重なり方 1000 通りで、右に重ねたものと同じ木を示す。10 万個を左に重ねて走る（前の実装ではスタックあふれで落ちる）。
- **証明（`scripts/lint/proofs/Continuation`、公理は `propext`・`Quot.sound`）**：区切りを適用し終えるまでの手数は、重なり方に依らず区切りの数の 2 倍未満（`applied_in_steps`・`steps_lt_twice_count`）。向きを直しても表すものは同じ（`composed_of_rotated`）。**模型にないもの**：区切りが操作を行う場合（その手で適用は終わる）、型のそろい方（TypeScript が検査する）、1 手の時間、継続を 2 回呼ぶ場合（列は書き換えないので、呼ぶたびに向きを直す。どの回も上の限りの内）。
- **再帰の深さの限界（スタック）**：`Effect.gen` の再帰 2176 段、`bind` の再帰 9153 段、ただの関数 11264 段、`yield*` で再帰するただの生成器 4352 段。`gen` の限界は言語の生成器の限界の半分で、組み立てが先に進む（最初の yield まで本体を走らせる）ことから来る。次の節で、本体を後回しにする節を足して直した。

### Kiselyov・Ishii「Freer Monads, More Extensible Effects」Haskell 2015（追記）

- **確かめ方**：本文。今回読んだのは 2.6 節、3.1 節、3.3 節の前半。未読：3.2、4〜9 節。参照先の van der Ploeg・Kiselyov「Reflection without Remorse」（Haskell 2014）は取得したが未読。
- **2.6 節**：`bind` は左の引数をたどるので、左に重なった `bind` は連結の左結合と同じく遅く、n 回の要求で O(n²)。
- **3.1 節**：継続を関数に合成せず、型のそろった列（`FTCQueue`）として持つ。`bind` は列の右に足すだけ。`qApp` は先頭を適用し、残りはそのまま後ろに付ける。「先頭の適用が定数時間なら、`qApp` は平均で定数時間」。
- **このコードでは**：`Segments`・`applied`・`continuedBy` がそれぞれ `FTCQueue`・`qApp`・`Impure u (q |> k)`。論文にないのは、向きを直す処理をループにしたこと（Haskell は再帰で足りる）と、型の等しさを関数で包んで表したこと。
- **`continuedBy` は自前の名前。** 論文はこの操作を演算子（`|>`・`><`）と `bind'` で書き、語の名前を付けていない。最初は `followedBy` としたが、Arrow（Kotlin）・cats（Scala）・Bow（Swift）の `followedBy` は「1 つ目の結果を捨てて順に実行する」（Haskell の `>>`）で、意味が逆になるのでやめた（ライブラリの分は検索結果の要約で、文書の本文は未確認）。

## 再帰するブロックは、段数ぶんのスタックを使わずに走るか

### 定式化（自分のもの）

- **式**：`gen` が本体を走らせるのを後回しにした節（`Deferred`）を置く。`bind` はその節にも区切りを足すだけで、節を進めるのは実行する側のループ（`undeferred`）。したがって、ブロックが自分に `yield*` しても、呼び出しは入れ子にならない。
- **予言**：`Effect.gen` の再帰は、段数に比例する時間で、スタックの限界なしに走る。表す木は変わらない（後回しにするだけで、走らせる本体は同じ）。

### 自分で確かめたこと（2027-01-03）

- **計測**：`Effect.gen` の再帰（自己・末尾・相互）は、前は 2176 段が限界。いまは 2000 段 15〜23 ms、1 万段 76〜91 ms、10 万段 845〜952 ms、100 万段 17〜25 秒。100 万段は 10 万段の 20 倍を超え、比例より重い（原因は未確認）。`bind` で書いた再帰は変わらず、9153 段が限界（利用者の関数の再帰そのもの）。
- **遅くなったものと、その直し（2027-01-03、同じ個数で測り直した）**：最初の形は、後回しの節に「何もしない区切り」（`value => pure(value)`）を 1 つ持たせていた。その区切りがブロックの最後まで残り、1 手ごとに節と列を余分に作っていたので、`yield*` が 10 万個のブロックは 120 ms → 167 ms（約 4 割増）、小さなブロック 10 万個は 510 ms → 705 ms、ブロックの中の小さなブロック 3 万個は 205 ms → 247 ms になった。区切りを持たない節（`deferred`）と、区切りを足された節（`deferredContinuedBy`）に分けると、116 ms・520 ms・219 ms に戻った（前との差は 0〜7%）。最初の報告の「3 割」は別の個数からの換算で、実測ではなかった。
- **`perform` の節も「何もしない区切り」を持っていた**（2027-01-03）。外すと、`yield*` が 10 万個のブロックは 116 ms → 約 87 ms、小さなブロック 10 万個は 520 ms → 約 443 ms、入れ子は 219 ms → 約 188 ms になった。効かなかった試し：`yield*` の反復子を生成器でなくただのオブジェクトにする、区切りが 1 つのときの近道（どちらも差は測定のぶれの内）。Effect を通さない生成器だけなら 10 万個で 9 ms なので、まだ約 10 倍の開きがある。残りは節ごとに持たせている関数の分と見ているが、測って分けてはいない。
- **`effect.ts` が行数の上限を超えたので、操作の表の型（`SignatureOf`・`OpOf`・`OutcomeOf` など）を `signature.ts` に分けた。** 先に試した 2 つは成り立たなかった：継続の列を別ファイルにすると、型だけの参照でも循環として止められる。`Effect.gen` を別ファイルにすると、同じ名前 `Effect` の型と値を 2 つのファイルから 1 つの入口に出せない（TypeScript は値の側を落とす）。
- **本体が走る時点が変わった。** 前は `gen` を呼んだときに最初の `yield` まで走った。いまは、プログラムの最初の節を見たとき（`undeferred`。`fold`・`interpret` が呼ぶ）に走る。`handle(Effect.gen(…))` は `fold` を通るので、`handle` を呼んだ時点で走る。プログラムの値を走らせるたびに、本体は最初から実行される。
- **通し忘れは型が止める。** `Effect` の `tag` は 3 種類になり、`"pure"`／`"impure"` を読む側は `undeferred` を通さないと型エラーになる。継続の結果も `Effect` なので、毎回通すことになる。
- **性質テスト（`src/shared/model/effect.gen.pbt.ts`）**：木をたどるブロックの法則（1000 本）は変更なしで通る。10 万段の再帰を走らせるテストを足した（前の実装ではスタックあふれで落ちる）。
- **証明は足していない。** `Notation` の模型は木で止まり、スタックを持たない。

### Bjarnason「Stackless Scala With Free Monads」Scala Days 2012

- **確かめ方**：本文。読んだのは 3 節、4.1〜4.2 節、6.1 節。未読：1〜2 節、4.3〜4.4 節、5 節、6.2 節以降、7 節。
- **3 節**：`Trampoline` は `Done(v)`（返す値がある）と `More(k)`（`k` は少し働いて次の手を返すクロージャ）の 2 つ。再帰する関数は直接呼ばずに次の手を返し、`runT` が末尾再帰で全部の手を実行する。「スタックをヒープと引き換える」。
- **4.2 節**：`flatMap` を呼び出しではなく構築子（`FlatMap(sub, k)`）にし、「次の手へ進める」（`resume`）と「全部の手を走らせる」を分ける。
- **6.1 節**：同じ `resume` が、どの自由モナドにも書ける（`Either[S[Free[S, A]], A]` を返す）。
- **このコードでは**：`Deferred`・`undeferred` が `More`・`resume`。`FlatMap` 構築子にあたるものは、節が持つ区切りの列（前の節の `Segments`）。違いは、後回しにするのが `gen` の本体だけであること（`bind` の引数は後回しにしない）。

### 名前の出どころ

- **`defer`**：cats の `Free.defer`（「`Free[F, A]` の値を作るのを後回しにする」）。同じ関数の前の名前 `Free.suspend` は 1.0.0-MF で非推奨になり、`defer` に替わった（ソース `free/src/main/scala/cats/free/Free.scala` で確認）。PureScript の `Control.Lazy` も、評価を後回しにできる型の操作を `defer :: (Unit -> l) -> l` と呼ぶ（ソースで確認）。
- **`resume` は使わなかった。** 論文と cats は「1 層ぶん評価する」関数を `resume` と呼ぶが、このコードでは handler が受け取る「プログラムの残り」がすでに `resume` なので、`undeferred` にした。
- **公開するのは `undeferred` だけ。** `Deferred`・`Undeferred` の型と、節を作る関数 `deferred` は `effect.ts` の外に出していない（外で名前を使う場所がなかった。`bind` で書く深い再帰に `deferred` が要る場面も本番にない）。
- **読み合わせ**：中身を知らない読み手は、`Deferred`・`Undeferred`・`undeferred` を名前と型から正しく予想した。`started`（節の中の関数）は真偽値に見えると指摘された（`effect.ts` の外からは触れないので、そのままにした）。

## 名前の付け方

### Feitelson ほか「How Developers Choose Names」（arXiv:2103.07487、2021）

- **確かめ方**：本文。読んだのは要旨、4.C 節、5 節、7 節。未読：2〜3 節、4.A〜4.B。
- 2 人が同じ名前を選ぶ確率は中央値 6.9%。名前が誤解されるかは予測しにくく、確かめるしかない（7.A 節）。語の選び方は説明文の言い回しに引っぱられる（RQ1.1）。概念 → 語 → 並べ方の 3 段で考えさせると、審査員の評価で 2 対 1 で良くなった（著者は「長く考えただけかもしれない」と書いている）。
- **このコードでは**：検証の段の「名前だけを読ませる」手順の根拠。

### Arnaoudova・Di Penta・Antoniol「Linguistic Antipatterns」EMSE 2016

- **確かめ方**：本文。読んだのは要旨、2 節、分類表の一部。検出は品詞の解析と WordNet に頼るので、採っていない。

## 取得の失敗で 1 回だけやり直す（PR #74 の周）

新しく読んだ文献はない。自分で確かめたこと：

- **式**：1 回の認識で試す回数は 2 以下。2 になるのは、1 回目が `assetUnavailable` で理由が `timedOut` か `unreachable`、かつ 2 回目の前にジョブが取り消されても時間切れにもなっていないとき、ちょうどそのとき。結果は最後に試した回の結果。証明はしていない。`pipeline.test.ts` の例（理由 3 つ × 2 回目の結果、取り消し、時間切れ）で確かめた。
- **わざと壊した版が落ちる**：やり直しの前の `CheckAbort` を外すと、「取り消された・時間切れのジョブはやり直さない」のテストが落ちる。
- **やり直しは認識のプログラムの中（`retryingOnce`）に置く。** offscreen のジョブ側で `RecognizeText` を 2 回出すと、90 秒の期限は認識 1 回ごとに取り直されるので、ジョブ全体では 180 秒まで延びる。期限を決めた `ReadNow` の内側でやり直せば、2 回とも同じ期限で切れる。
- **期限は取得の途中では切れない。** `CheckAbort` は手順の合間にだけあり、`EnsureVocab` の中の fetch（1 取得元 30 秒）は止めない。これはやり直しの前からの性質。
- **名前の読み合わせ**（中身を知らないエージェントに、名前・型・置き場所だけを読ませた）で食い違ったもの：`MAY_COME_NEXT_TIME`（主語がなく、次の依頼のことに読める）→ `RETRYABLE`、`Loaded`・`LoadedSession`（成功した状態の名前に読める）→ `LoadResult`・`SessionResult`、`step`（インタプリタの 1 手に読める）→ `settleStep`、`Download`（引数の束なのにダウンロードそのものに読める）→ `DownloadNeeds`、`ASSET_UNAVAILABLE`（エラーコードに読める）→ `ASSET_UNAVAILABLE_MESSAGES`、`replyToFailure`（返信を送る動作に読める）→ `failureReply`、`downloadAndVerify`（取得元を順に試すことが名前にない）→ `downloadFromSources`。
- 同じ読み合わせで、取得の理由の名前も直した：`unreachable`（「到達しないコード」の語と重なる）→ `fetchFailed`、`timedOut`（`OcrFailure` の種類と同じ語で、ジョブ全体の時間切れと紛れる）→ `fetchTimedOut`、`corrupted`（「壊れた」と読めるが、確かめているのは SHA-256 の不一致だけで、差し替えや改ざんも含む）→ `hashMismatch`。

## `cascade.ts` の名前の読み合わせ（PR #74 のあとの周）

新しく読んだ文献はない。改名だけの周。中身を知らないエージェントに、名前・型・置き場所だけを読ませて直した。

- **「wider model」は機械学習では「チャンネル数が多いモデル」を指す**（Wide ResNet など）。ここで違うのは入力の横幅で、長い行のためのもの。`nextFallbackModel` → `modelForLongerLineAfter`、`runWiderFallbackProgram` → `rereadForLongerLine`、`WiderFallbackParams` → `LongerLineRereadParams`。
- **「fallback」は失敗時の代替に読める。** 実際は確からしさが低いときの読み直しなので「reread」にした。`runSelectiveTtaProgram` → `rereadWhileUnsure`（`UntilConfident` だと、確かになるまで続くと読める。実際は手が尽きても終わる）。
- **「Reading」は日本語の OCR では「読み（よみ）」に読める**という指摘があり、型の名前は `ModelPrediction` にした（`PrimaryResult` から）。
- `WIDE_PAD` は「幅の広いモデル」と紛れるので `LOOSE_PAD`。`useNormalized` は同じ概念の別名だったので `normalizeContrast` に揃えた。`best` → `bestSoFar`。
- **順番を表す語（`first`・`once`・`next`）で名前を作ると、概念が名前に入らない。** `runPrimaryCascadeProgram` を一度 `firstPrediction` にしたが、最大 3 回読んだ結果なので「最初の予測」ではない。上流（NDLOCR-Lite の `process_cascade`）の語に戻して `predictByCascade`。`runParseqStep` も一度 `readLineOnce` にしたが、回数は名前で言うことではないので `predictLine`。
- `run…Program` の `run` は外した（返すのはプログラムの記述で、実行しない）。公開している `recognizeLineProgram` と `lineRecognitionWire` は、このコードの語（`…Program`、`Wire`）に沿っているので変えていない。
- **直していない指摘**：操作の引数 `pad` は、機械学習では畳み込みや系列の詰め物を指す（ここでは切り出しの余白）。操作の形（`RunParseq`）の一部なので変えていない。

## 公開される名前の読み合わせ：1 つの語が 2 つのものを指す（PR #75 の周）

新しく読んだ文献はない。改名だけの周。公開される型と操作の種類を 3 組（OCR、背景・offscreen・通信、ページ側）に分け、コメントを除いた宣言だけを、中身を知らないエージェントに読ませた。指摘は合計 75 件。

- **直した 4 件**：`"ocr:toggle"`・`"ocr:close"` → `"overlay:toggle"`・`"overlay:close"`（背景側は同じものを `ToggleOverlay` と呼んでいた）。`"ocr:captured"` → `"ocr:screenshotTaken"`（撮影直後の通知で、ジョブの完了ではない）。切り抜きの `focus` → `cursor`（DOM のフォーカスを持つのは検索欄だけ。`.focus()` を呼ぶ箇所は 1 つ）。ランタイム間の `…Msg` → `…Request`（TEA の `Msg` と同じ語だった）。
- **読み合わせの案をそのまま採らなかった例**：保存した切り抜きの一覧を `ClipDrawer` に改める案は、画面の文言（「クリップボード」）と manifest のコマンド名（`open_clipboard`。利用者のショートカット設定が結び付いている）に反する。指摘が当たっていても、案の語は、画面・manifest・上流にある語と照らしてから採る。
- `clipboard` は、少数派の OS 側を改めた：`"clipboard:write"` → `"systemClipboard:write"`、`WriteClipboard` → `WriteSystemClipboard`。機能の名前（保存した切り抜きの一覧）は画面どおり「クリップボード」のまま。
- **読ませ方**：コメントと import を除いた宣言を 1 ファイルにまとめ、そのファイルだけを読ませる。報告は「読めなかった名前」「別の定着した意味がある名前」「同じ語が 2 つを指す・2 つの語が同じものを指す」「手順の位置や詰め物で作った名前」の 4 分類で、悪い順に並べさせる。

## 公開される名前の読み合わせ：ブラウザや一般の語と紛れる（PR #75 の周）

新しく読んだ文献はない。改名だけの周。

- `ReadLocalStorage`・`WriteLocalStorage`・`ReadSessionStorage` → `ReadLocalExtensionStorage`・`WriteLocalExtensionStorage`・`ReadSessionExtensionStorage`（ページの `localStorage` ではなく `chrome.storage`）。
- `dir`・`DirMode`・`ChangeDir` → `writingMode`・`WritingMode`・`ChangeWritingMode`（縦書き・横書きを指す語は CSS の `writing-mode`）。**保存済みの設定のキーは `"dir"` のまま**（`program.ts` の読み出しと `panel.ts` の書き込みの 2 か所で対応させる。変えると利用者の設定が消える）。
- `WaitForFrame` → `WaitForAnimationFrame`。**`YieldFrame` は読み合わせの案（`AwaitAnimationFrame`）を採らなかった**：handler は `setTimeout(0)` で、描画のフレームを待っていない。`YieldToEventLoop` にした。名前だけを読んだ案は、実装と照らしてから採る。
- `CheckAbort` → `AbortPoint`（真偽を返す問い合わせに読めた。実際は「ここで終わってよい」という点で、終えるかどうかは wire が決める）。
- **直していない指摘**：`AbortSignature`・`AbortableOcr…` は `AbortSignal` に似ているという指摘。`…Signature` はこのコードの決まった形で、`Abortable` は「`Abort` を出しうる」で意味が合っているので変えていない。

## 公開される名前の読み合わせ：概念が名前に入っていない（PR #75 の周）

新しく読んだ文献はない。改名だけの周。

- `ToggleOverlay` の `previous` → `overlayTabId`（model の同じ項目の名前。いまオーバーレイが開いているタブ）。
- `WaitCleanPaint`・`CleanPaintReady` → `WaitForRepaintWithoutUi`・`RepaintedWithoutUi`（撮影の前に、閉じたパネルと隠したトーストが画面から消えるのを待つ。何が「clean」かが名前になかった）。
- `ClipCopiedExpired`・`SelectedClipsCopiedExpired` → `ClipCopiedMarkExpired`・`SelectedClipsCopiedMarkExpired`（切れるのは「コピーしました」の印）。
- `DeleteClipCommitted` → `ClipRemovalFinished`（確かめた意味：消える動き 140 ms が終わったという知らせで、DB の commit ではない）。
- `OcrResultResponse`・`"ok"` → `OcrReply`・`"recognized"`（Result と Response の重ね言葉。`Reply` はこのコードで返事を指す語）。トーストの `"ok"` は別の型なのでそのまま。

## 新しい名前の再読（PR #75 の周）

3 つのまとまりで付けた名前を、宣言だけを 2 人の読み手に読ませた。33 個のうち、意味を取り違えた名前はなかった。確信が中程度だったものから 2 つを直した。

- `ClipRemovalFinished` → `ClipRemovalAnimationFinished`（保存からの削除が終わった、とも読めた）。
- `WaitForRepaintWithoutUi`・`RepaintedWithoutUi` → `…WithoutExtensionUi`（ページの UI か拡張の UI かが分からなかった）。
- **直していない指摘**：`clipboard` が一覧を指すこと（`OpenClipboard`、`"clipboard:toggle"`）は、読み手 2 人とも「`systemClipboard` との対比と `clips:*` から消去法で分かった」と答えた。画面の文言と manifest に合わせて残すと決めた語なので、そのまま。`overlayTabId`（対象のタブとも読める）、`AbortPoint`（「ここで中断する」とも読める）、`ScrollToClipAtCursorAfter`（`DispatchAfter` と同じ形）は、読みは合っていたので残した。

## `clipboard` は OS のものだけを指す（PR #75 のあとの周）

新しく読んだ文献はない。改名だけの周。再読で 2 人とも消去法でしか読めなかった語を、決めてもらった上で直した。

- 切り抜きの一覧の側を `clips`・`ClipPanel` に：`"clipboard:toggle"` → `"clips:toggle"`、`OpenClipboard` → `OpenClipPanel`、`ClipboardMsg` → `ClipPanelMsg`、`FocusClipboardSearch` → `FocusClipSearch`、パネルの状態の種類 `"clipboard"` → `"clips"`、`src/widgets/clipboard/` → `src/widgets/clips/`。
- OS 側は `system` を外して元に戻した：`"clipboard:write"`、`WriteClipboard`。
- **変えていない語**：画面の文言「クリップボード」、manifest のコマンド名 `open_clipboard`（利用者のショートカット設定が結び付く）、権限 `clipboardWrite`、promo のスライド名。利用者が見る語とコードの語は、ここでずれる。
- **一括置換の落とし穴**：`Clipboard` を含む外の名前に当たった（lucide のアイコン `ClipboardList`、DOM の `ClipboardEvent`、OS 側のファイル `./clipboard`、型 `ClipboardPage`）。型検査で全部出たが、置換の前に「外から来る名前」を除外の一覧にしておく。
- **`check` が見ていない場所**：`promo/` は `typecheck:promo` でしか型検査されず、CI にも `check` にも入っていない。PR #75 の `DirMode` → `WritingMode` で promo の import が壊れていた（この周で直した）。`src` の公開される名前を変えるときは `promo/` も grep する。

## 切り抜きの文字列の編集と「抽出時に戻す」（PR #77 のあとの周）

新しく読んだ文献はない。機能追加の周。決めてもらったこと：保存・取り消しボタンで確定する／確認なしですぐ戻す／空では保存できない。

- **形**：`ClipItem` に `extractedText: Maybe<string>` を足した。`just` なのは「いまの `text` が抽出時と違うあいだ」だけ（抽出時と同じ文字列に編集し直すと `nothing` に戻る）。何回編集しても、戻る先は抽出時の 1 つ。
- **法則（PBT）**：何回編集しても `revertClipTextToExtracted` で元の切り抜きに等しくなる／`extractedText` が `just` ⇔ `text` が抽出時と違う／編集が変えるのは `text` と `extractedText` だけ／戻すのは冪等。保存形は、編集機能より前の形（項目なし）を「未編集」として読む。
- **経路**：削除と同じ。画面（`SaveEdit`）→ `"clips:edit"` → 背景の `EditClip` → 保存の直列キュー。画面は返事を待たずに自分の model を先に書き換える。空の文字列は、画面（保存ボタンが押せない）と背景（`ok: false` で何もしない）の両方で止める。
- **編集中のキー**：下書きがあるあいだ、パネルのキー操作（矢印・Enter・Space・p・s・/）は全部やめて、Esc（取り消し）と修飾キーつき Enter（保存）だけを拾う。これをしないと、入力欄で矢印や Enter が奪われる。e2e で実際に「p s/」と改行を打って確かめた。
- **不変条件**：下書きがあるなら、プレビュー中の切り抜きが一覧にある。プレビューを動かす遷移（切り替え・閉じる・削除・ほかのタブでの削除）は下書きを捨てる。更新の PBT に入れた。
- **lint に言われたこと**：生の `<textarea>` は不可（`shared/ui` に `TextArea` を作り、例外の表に足す）／省略可能な項目は不可（保存形も `Maybe` のまま持つ。JSON にそのまま入る）／`kind` の比較と、空の枝を持つ JSX の三項は不可（`maybe`・`when`）。
- **名前の読み合わせで直したもの**：`revert…` だけだと「1 つ前に戻す（undo）」と読めるので、`…ToExtracted` を付けた（`"clips:revertToExtracted"`、`RevertClipToExtracted`）。`dropStaleEditDraft` → `dropEditDraftWithoutPreview`。`editClipText` → `replaceClipText`（画面の「編集中」と紛れる）。
- **ほかのタブでの保存**：編集していないタブは `ClipsChanged` でそのまま新しくなる。古いままになるのは編集中の下書きだけなので、下書きに「始めたときの文字列」を持たせ（`ClipTextDraft { text, startedFrom, side }`）、切り抜きの `text` がそれと違うあいだだけ、見出しに「編集中／最新」の切り替え（既存の `ToggleGroup`）を出す。「最新」は同じ場所に読み取り専用で出す。下書きには触らない。経緯：説明文は長い → 「最新を読み込む」ボタンは入力が消える → 入力欄の上に箱を積む形は、1 行の見本でしか成り立たず、長い文章では入力欄がつぶれる（飾りの箱と見出しも増えた）→ 同じ場所で切り替える、に落ち着いた。**画面の見本は、実際にありそうな長さの文章で撮ること。** 変わった部分に印を付ける案（共通の頭と尻尾のあいだを強調）は入れなかった：全体の書き換え・離れた 2 か所・削除だけ、をまともに扱うには本物の差分が要り、そこまでやる価値がまだ無い、という判断。編集中にほかのタブで切り抜きが削除されたら下書きごと消す（保存先が無い下書きを残すと、扱いが増えるだけ、という判断）。
- **下書きの置き場所**：はじめは `ClipPanelState` に `previewId` と `editDraft` を並べ、プレビューが変わる 4 か所で下書きを消し、「下書きがあればプレビュー中」を PBT で見張っていた。`preview: Maybe<{ id, draft }>` にまとめると、プレビュー無しの下書きは型で書けなくなり、4 か所の消し忘れと専用の後始末関数が要らなくなった。切り抜きが無くなったらプレビューごと外す（`reconcilePreview`）ので、宙に浮いた `previewId` のせいで Esc を 1 回余分に押す、という元からの小さな不具合も消えた。widget の props（`previewId`、`editDraft`）は変えていない。
- **見出しと動き**：「編集済み」の印をプレビューの見出しに置くと、文字数が 3〜4 桁のときに見出しが折り返した（見本が 16 文字だったので気づかなかった）。印は一覧の行（「文字数 · 時刻 · 編集済み」）に移し、見出しの題と文字数は折り返さないようにした。編集の足元（取り消し・保存）は常に置いて引き出しで開閉し（一覧の足元と同じ `footDrawer`）、本文は `key` を文字列にして、編集開始・保存・取り消し・戻すのたびにフェードし直す。
- **切り替えの印のずれ（自分で測った）**：`ToggleGroup` の印は幅を「トラックの n 分の 1」で計算するが、項目は `flex: 1` で、各項目は自分のラベルより狭くならない。ラベルの長さが違う「編集中／最新」では項目が 57px と 46px、印は 51.5px になり、印の中心とラベルの中心が 2.75px ずれた（実ブラウザで `getBoundingClientRect` を測定）。これまでの利用箇所はラベルが同じ長さで、表に出ていなかった。トラックを等幅の列の grid（`gridAutoColumns: 1fr`）にして、項目も n 分の 1 にした（測り直して差 0）。e2e で印と選ばれた項目の位置・幅の一致を見張る。
- **残したもの**：`extractedText` は名前だけでは「常に入っている」と読める。型（`Maybe`）とコメントで補っている。

## この記録より前に読んだもの

中身はここに書き写していない。使うときは読み直す。

- Petricek・Orchard・Mycroft「Coeffects」ICFP 2014
- Kiselyov・Ishii「Freer Monads, More Extensible Effects」Haskell 2015
- Libkind・Spivak（多項式関手とパターン）
- Leijen「Structured Asynchrony with Algebraic Effects」MSR-TR-2017-21
- Clarkson・Schneider（hyperproperties）
- Pasqua・Ceccato・Tonella
- **配線をレンズ（`show` と `send` の組）として書く試し書き。** 正しい使い方は型検査を通り、誤り 3 通り（親の `dispatch` をそのまま渡す、親にないメッセージを作る、合わないインターフェースを合成する）は型エラーになった。合成は恒等と結合の法則を満たした（PBT）。`show` が状態の関数でない（呼ぶたびに変わる）と、描いたときの位置と送るときの位置が食い違い、合成の等式が破れた。
- **配線のファイルに違反を 7 種類書いて、置き場所ごとに比べた。** グローバル・`async`・変数の書き換えは、ハンドラの層（`entrypoints`）に置いても `effect/purity` が止めた（このルールは全層に当たる）。差は、権限になりうる型を引数に書けることだけ（`effect/externaltypes` はハンドラの層が対象外）。DOM なしの型検査が止めるものは、すべて lint も止めた。引数で関数を受け取って呼ぶ違反は、どこに置いても通った。
- **スライスの公開の入口が tsx も公開していると、DOM なしの型検査の対象からそのスライスを import できない。** 入口を迂回する import は steiger が止める。配線（部品の型を参照する）は、DOM ありの純粋な層（`pages/*/ui`）に置いた。
- **steiger の `no-ui-in-app` には例外が明記されている**（1 ページだけで Pages 層がないなら可。README を本文で確認）。ただし画面と model を `pages/content` に置けば、ルールを切らずに済んだ。
- **`entities` のスライスどうしの参照は `@x` で通る**（`entities/ocr/@x/messaging.ts`。steiger が通すことを確かめた。FSD の文書はサブエージェントの引用で、本文は未確認）。
- **画面が描く途中で読んでいた外の値（画面の大きさ、時刻）は、モデルに入れて購読のメッセージで更新する形にできた**（`ViewportResized`、`ClockTicked`）。これで配線の `send` は状態を使わなくなり、「描いてから押すまでに状態が変わる場合」の問いが消えた。Elm の `Browser.Events.onResize : (Int -> Int -> msg) -> Sub msg` と同じ形（ソースの引用をサブエージェント経由で確認。本文は未読）。
- **同じスライスの中の部品に、配線は要らなかった。** `ClipboardPanel` の内側の 7 部品は、外側と同じメッセージ型の `dispatch` を受け取るだけで、関数の props 28 個が消えた。配線が要るのは、互いを知らない部品をつなぐ境目だけ。`composeViewWire` は使う箇所がないままで、入れていない。
- **「引数で関数を受け取って呼ぶ」は、純粋さの違反ではない**（Melicher ら、Wyvern 2.3 節で確認済みの内容）。純粋な層は権限を自分で手に入れられないので、渡される関数も権限を持たない。穴として数えていたのは誤り。
- **`formatRelativeTime` は差を 0 で止めるので、時計が 0（まだ読んでいない）でも「たった今」になる。** 一覧にあった `now > 0 ? now : item.createdAt` の分岐は結果を変えていなかった（テストで確認して削除）。
- **部品のメッセージをページのメッセージにどう入れるかは、「積のインターフェース」が答えになる**（Spivak「Poly」3.2 節・例 3.3 を本文で確認）。同じ状態の上に 2 つのインターフェースを重ねたものは積で、その入力は 2 つの入力の**交わらない和**になる（例：`Ry^{r,b} × Ry^{1} ≅ R²y^{r,b,1}`）。重ねた系は、元の 2 つから一意に決まる。
- **和の上の処理は、成分ごとの処理の組で決まる**（Swierstra「Data types à la carte」3 節・6 節を本文で確認。`f :+: g` の代数は `f` と `g` の代数から作る。自由モナドの項でも同じ）。同じ成分が 2 回現れると単射が一意でなくなるが、処理が左右を区別しなければ害はない（4 節）。読んでいない節：5 節・7 節。
- **名前で合わせる合併は「つぶれる和」で、交わらない和とは別物**（Garrigue「Code reuse through polymorphic variants」5 節を本文で確認）。共通の祖先を共有できる代わりに、同じ名前が同じ意味を持つことが条件になる。交わらない和では、共有したいものが 2 つに分かれる。
- **TypeScript の合併型は、名前の重なりを何も指摘しない**（試し書きで確認）。同じ `kind` で中身が違う場合、同じ `kind` で意味が違う場合、部品がページ内部のメッセージと同じ `kind` を宣言した場合の 3 つとも、型検査を通った。包んで入れる形では 3 つとも別の値になる。
- **スライスの公開の入口は、実行環境ごとに分けてよい**（FSD「Public API」の Environment-specific Public APIs。サブエージェントの引用で、本文は未確認）。`index.model.ts` を置いて DOM なしの側から読む形は、steiger・DOM なしの型検査・自作 lint を通った。
- **遠くの相手を呼んで返事を待つ形は、「呼び出し」と「結果」の 2 つの信号に番号を付けて組む**（Ahman・Pretnar「Asynchronous Effects」POPL 2021、2.1 節・5.3 節を本文で確認。`call : A × int`、`result : B × int`。番号は**呼ぶ側**が振る）。読んでいない節：3 節・4 節。このコードでは受け取った側が入口で番号を振り（`Received`）、返事は `Reply` という操作 1 種類にした。番号の型が返事の型を運ぶので（`CallNo<Response>`）、種類と返事の組み合わせは値の型で決まり、種類ごとに型が変わる場合分けは要らなくなった。
- **同じ番号の呼び出しが 2 つ届くと、`update` は両方に答えを出す。** 性質テストが反例を出した（実行中のジョブを取り消したあと、同じジョブの実行要求が来る）。入口で、待っている番号と同じ番号の呼び出しを断る形にした（`acceptCall`）。
- **3 者を通すテストの後始末は、ジョブを始めた順ではなく offscreen が走らせる順に終える。** 始めた順だと、同じ番号のジョブをもう一度始めたときに、待ち行列の後ろのジョブが終わらないまま残る。
- **GADT は「構築子ごとに型引数が決まり、場合分けの枝の中でその型が分かる」データ型**（Peyton Jones ら「Simple Unification-based Type Inference for GADTs」ICFP 2006、2 節を本文で確認。`eval :: Term a -> a` の例）。読んでいない節：3 節以降。**TypeScript 7.1 は場合分けで型引数を絞らない**（試し書きで確認。`kind === "A"` の枝で `Out[K]` 型に文字列を返すと型エラー）。
- **GADT がない言語では、構築子に「型が等しい」ことの証拠を持たせて代用できるが、証拠は関数の組になる**（Cheney・Hinze「First-Class Phantom Types」導入部、Yallop・Kiselyov「First-class modules」2 節を本文で確認。欠点として、注釈の負担、恒等関数の呼び出し、を挙げている）。TypeScript でも型検査を通ったが、操作が関数を持つので「操作はデータだけ」と両立しない。
- **操作を 1 つの表（種類ごとに引数の型と結果の型）から作ると、`perform`・`interpret`・`bind`・場合分けが `as` なしで型検査を通った**（試し書きで確認。TypeScript 4.6 の「Indexed Access Inference Improvements」が公式に説明している形。表は Plotkin・Pretnar 2.1 節の signature、`op : α → β` の集まりにあたる）。継続が別の操作の結果を受け取る節は型エラーになった。実装には入れていない。
- **関数をデータで表して `apply` で戻す変換（defunctionalization）で、型を保つには GADT が要る**（Yallop・White「Lightweight higher-kinded polymorphism」1.2 節を本文で確認。Pottier・Gauthier の引用で、その論文の本文は未読）。操作と handler の関係はこれと同じ形。
- **印だけの型引数は共変になる。** `CallNo<{ok, cancelledCount}>` が `CallNo<{ok}>` に代入でき、取り消しの返事を `{ ok: true }` で済ませても型検査を通った。印の中身を `in out` 付きのインターフェースにすると不変になった（TypeScript 4.7 のリリースノートは、必要より厳しい指定を「可能だが勧めない」と書いている）。`string & 注釈付きインターフェース` の形では効かず、関数型の印は「操作はデータだけ」の lint が止めた。
- **操作の表（signature）を実装に入れた。`S` が型引数のまま `S[K]["out"]` を代入先にすると、何でも代入できる**（試し書きと実コードで確認。数値も `unknown` も通った。TypeScript が代入先を制約の `unknown` まで緩めるためと見ているが、TypeScript の文書では未確認）。結果の型を条件型（`S[K] extends { out: infer Out } ? Out : never`）で取り出すと、`S` が型引数の間は独立した型になり、`unknown`・数値・操作そのものを継続に渡す誤りは型エラーになった。**「別の種類かもしれない結果」を渡す誤りは通る**（`OutcomeOf<S, keyof S>` が `OutcomeOf<S, K>` に代入できる）。種類に不変の印（`in out`）を足すと止まるが、種類を隠す 1 か所（`impure`）が二重の `as` でないと書けなくなったので、入れていない。具体的な signature を使う側（handler の表、プログラム、配線、`relayWire`）の誤りはすべて型エラーになった。
- **操作と継続の 1 節は、論文では operation call と呼ばれる**（Pretnar「An Introduction to Algebraic Effects and Handlers」MFPS 2015、1 節・図 1 を本文で確認。`op(v; y. c)`）。Freer の論文の構築子名は `Impure`。型の名前は `OpCall` にし、`tag` の値は `"pure"`／`"impure"` のままにした。
- **操作の呼び出しの「種類」は存在型で、使う側は種類を名指しできない関数を渡す形にすると、`as` なしで厳密になった**（Mitchell・Plotkin「Abstract Types Have Existential Type」TOPLAS 1988、3.4 節の `pack`／`abstype` の規則と 3.8 節を本文で確認。3.8 節は、`abstype` を多相関数の適用として読む Reynolds の見方を、`pack` の形に限れば同じ意味として挙げている。全称型による一般の定義は別の論文 [64] にあり、未読）。節は `op`・`cont` の欄を持たず、`unpack(on)` が「どの種類でも通る関数」に 2 つを渡す。結果の型には種類の不変の印を足した。これで、前の周で通っていた誤り（別の種類かもしれない結果を継続に渡す、別の種類かもしれない handler を引く）を含む 5 通りが、本体の中で型エラーになった。**条件型だけの形で要った「種類を隠す 1 か所の二重の `as`」は、節を作る側が `on<K>(op, cont)` と呼ぶだけになって消えた。**
- **プログラムを分解する関数は `fold` の 1 つにした**（Plotkin・Pretnar「Handling Algebraic Effects」LMCS 2013、4.2 節末の「`f` が誘導する準同型」の定義と、4.3 節のあとの「逐次合成は自由モデルの普遍性が誘導する準同型として定義される」を本文で確認。Freer の論文 2.4 節の `Lan`／`∃x. (x → …) → g x → …` も本文で確認）。`bind` は「操作を包み直す」モデル、`substFree` は「配線した先へつなぐ」モデルへの `fold`。`unpack` に渡す関数は、渡す先の型から引数の型が決まるので注釈が要らない（種類を名指しして `impure<S, K, B>` と書く 1 か所だけ注釈が残る）。節の中身を値として読めないのは、文献でも同じ（計算を消費するのは handler だけ）。型引数のまま `Handlers` から handler を引くと種類が落ちるので、解釈器は `AsyncHandler<S, never>` に受けてから引く。
- **コマンドは signature で、コマンドからプログラムへの対応は配線（`createWire`）。** 以前の `relayWire` は出典を「Freer の論文 3.2 節の relay」としていたが、別物だった（本文で確認：論文の `handle_relay` はプログラムの中の操作に対する handler で、処理しない効果の操作を、続きを保ったまま次へ回し、結果を捨てない。見分けは合併 `Union` が実行時に持つ印で `decomp`（2.5 節）が行う。`Union` の実装の中身は読んでいない）。以前の形は、コマンドを「自前のコマンド | すべての操作」という印のない合併にして、表の有無で見分けていたので、`as` が 2 つ要り、型より項目の多い表を変数経由で渡すと操作が自前のコマンドとして実行される穴があり（試して確認）、結果だけが目的の操作もコマンドとして書けた。いまは `XxxCmdSignature`（各コマンドの `out` は `Maybe<Msg>`）で、操作をそのままコマンドにするものは `PerformedAs<S, 種類, Out>` で名指しし、表では `performedWith(nothing())` を当てる。表は全種類を覆うので見分ける処理がなく、`as` も穴もない。コマンドにしていない操作を update が出すと型エラー。
- **実行環境をまたぐ送信は、経路のメッセージをそのまま送る側の操作にした。** 送る側の signature に `Asked<経路, 種類>`（返事を待つ。結果は `Result<Maybe<返事>, SendFailure>`）と `Told<経路, 種類>`（待たない。結果は `undefined`）で名指しし、handler は経路から作る（`askChannel(経路)`・`tellChannel(経路)`、タブ宛ては `askTab`・`tellTab`）。以前は同じ内容を操作として手で書き直していた（7 操作）ので、handler がメッセージを組み立て直していた。文献の裏づけはない（自前の設計）。成り立つ性質は試して確認：名指ししていない種類の送信・欄の不足・handler の書き忘れ・待つ送信に待たない handler・宛先違いの handler は型エラー。タブ宛ては `in` に `tabId` を足した形で、操作をそのままメッセージとして送るので、タブへのメッセージに `tabId` の欄が付いて流れる（受信側の検査は余分な欄を見ない）。総称のまま欄を取り除く書き方は `as` なしでは書けなかった。content のコピーも同じ形にした：handler は「ページでコピーする」（`CopyText`）だけで、だめなら background に頼む（`clipboard:write` を `Asked` で）順序はプログラム `copyText` が書く。ページでのコピーは以前と同じく最初の操作なので、ユーザー操作からの段数は変わらない。
- **`interpret` の環境は必須の引数で、型は渡された環境から決まる。** `interpret<S, A, Env>(program, handlers: NoInfer<AsyncHandler<S, Env>>, env: Env)`：signature はプログラムから、`Env` は環境から決まり、handler の表はそれに照らして検査される（少なく要る handler は、引数の反変で通る）。これで `env as never` と、環境を省ける条件つきの可変長引数が要らなくなった。逆向き（`Env` を handler の表から推論する）は、TypeScript が交差型を推論せず 60 か所が型エラーになった。オーバーロードで省略可能にすると、実装との整合が緩くしか検査されないので不採用。環境の要らない呼び出し（テスト 30 か所）は `undefined` を渡す。環境が足りないときのエラーは、環境ではなく handler の表の引数に出る。
- **残る `as` はジェネレーターの `yield` の 1 つ。** `Generator<Y, R, TNext>` は `yield` が返す型を 1 つしか書けないので、操作ごとに違う結果の型は書けない。消すには do 記法（`Effect.gen`）をやめるしかない。`gen` が `bind` の連鎖と等しいことは性質テストが守っている。
- **結果の型を条件型にすると、手書きの配線 `(op) => …` は型検査を通らない**（`K` が型引数のままなので、具体的な結果の型を返せない）。`createWire` に種類ごとの関数を渡す形だけが通る。同じ表の部分（`Pick<OcrSignature, …>`）への埋め込み `(op) => ocrPerform(op)` は通る。
- **`effect/signature` は、制約が `LawfulOutcomes` の型引数を「操作の型引数」として数えていなかった**（`OutcomesOf` だけを見ていた）。`interpret` と `runCmdPrograms` に渡す操作の型は、名前が `Op`・`Outcomes` で終わらなければ検査されていなかった。制約の名前を集合で持つ形にして、どの名前にも「それがないと落ちるテスト」を付けた。
- **メッセージの経路も signature にした**（種類ごとに、運ぶもの `in` と受け手の返事 `out`）。メッセージの型と返事の表の 2 つを制約（`OutcomesOf`）で結んでいたのが、1 つの表になった。検査関数の表は値（`Channel<S>`）にまとめ、経路ごとの関数 12 個は 3 個になった。**返事の検査関数の取り違えは、変更の前から型エラーだった**（種類ごとに型が付いていた）。新しく型で止まるようになったのは、ジョブの番号で答える種類の指定だけ（返事がジョブの結果でない種類を入れると型エラー）。
- **経路の値は、signature の「型の表現」にあたる**（Cheney・Hinze「First-Class Phantom Types」2.1 節を本文で確認。`equal :: ∀τ. Rep τ → τ → τ → Bool`：表現の値が `τ` を決め、残りの引数はその型の素の値）。`receivedMsg(経路, msg, fresh)` は同じ形。TypeScript は素の値からも型引数の候補を取るので、`msg` を `NoInfer<…>` で包んで、signature が経路の値だけから決まるようにした（TypeScript 5.4 のリリースノート「The NoInfer Utility Type」を本文で確認：「中の型を推論の候補にしない」）。種類 `K` は `{ kind: K }` から推論する。`effect/inferred` は `NoInfer` の中を見ない。
- **経路の値を作れるのは `createChannel<…Signature>(…)` だけにした。** 型に、モジュールの外に出ない記号を鍵にした欄を持たせている。表を直接書いたもの、その場の表を `parseMsg` に渡すもの、別の経路のメッセージ、余計な欄つきのメッセージは型エラーになり、型引数なしの `createChannel(…)` は `effect/inferred` が止めた（試して確認）。これで `Channel` を「操作の型を運ぶ型」に数える理由が、書き方の約束ではなく型で成り立つ。singleton の論文（Eisenberg・Weirich 2012）は取得したが、定義の箇所を拾い読みしただけで、本文は読んでいない。
- **`effect/signature` は条件型の `infer` が導入する名前を、外部の型と見なしていた**（`effect/externaltypes` は扱っていた）。共通の関数に移して両方で使う形にした。
