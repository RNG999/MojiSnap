# 文献の記録

設計の周で読んだ文献。2 段目の最初に読み、6 段目で追記する。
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

## この記録より前に読んだもの

中身はここに書き写していない。使うときは読み直す。

- Petricek・Orchard・Mycroft「Coeffects」ICFP 2014
- Kiselyov・Ishii「Freer Monads, More Extensible Effects」Haskell 2015
- Libkind・Spivak（多項式関手とパターン）
- Leijen「Structured Asynchrony with Algebraic Effects」MSR-TR-2017-21
- Clarkson・Schneider（hyperproperties）
- Pasqua・Ceccato・Tonella
