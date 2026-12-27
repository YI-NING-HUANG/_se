# HW13：Lean 證明什麼？為什麼那樣就算證明完畢？

[`lean-minilib`](lean-minilib/) 是一個不依賴 Mathlib 的 Lean 4 迷你數學函式庫，約 13,000 行、1,200 個宣告，涵蓋邏輯、集合、數論、代數、分析、拓撲、幾何、機率等領域的骨幹定理。

- 專案說明：[lean-minilib/README.md](lean-minilib/README.md)
- 上游專案：<https://github.com/ccc-lean/lean-minilib>

> **最短的回答**
>
> Lean 證明的是：在明確定義與公理之上，一個形式命題的型別可以被某個證明項（term）建構出來。
> 而「證明完畢」不是因為看起來有道理，而是因為：證明項通過 kernel 的型別檢查、沒有 `sorry`、而且依賴的公理全部在公開白名單內。以下用 `lean-minilib` 的實際程式碼說明這句話的每一部分。

---

## 1. Lean 證明什麼？命題是型別，證明是項

《邏輯：從命題到形式化》第 1 章說，邏輯做的是「把推理變成可以機械檢查的東西」；第 8 章比較不同邏輯時，把類型理論的「證明的意義」寫成「型別檢查 + 歸納」。Lean 採用的是這條路線，也就是常說的 **Curry–Howard**：命題是型別，證明是那個型別的項。

| 數學寫法 | Lean 中的型別 | 證明項的形狀 |
|---|---|---|
| `P → Q` | 函數型別 | `fun hp => ...`：給一個 `P` 的證明，產出 `Q` 的證明 |
| `P ∧ Q` | 成對結構 | `⟨hp, hq⟩` |
| `P ∨ Q` | 標籤聯集 | `Or.inl hp` 或 `Or.inr hq` |
| `∃ x, P x` | 依賴成對 | `⟨witness, proof⟩` |
| `True` | 有居民的型別 | `trivial` |
| `False` | 沒有建構子的空型別 | 無法直接構造 |
| `¬ P` | 其實是 `P → False` | 給一個 `P` 的證明，回傳矛盾 |

所以 `¬ P` 不是一個神祕的邏輯算子，而是「從 `P` 推出矛盾」的函數。`by_contra` 的證明其實就是在操作函數。

看 `Minilib/Logic.lean` 裡的反證法：

```lean
axiom em (p : Prop) : p ∨ ¬ p

theorem by_contra {p : Prop} (h : ¬ p → False) : p := by
  cases em p with
  | inl hp => exact hp
  | inr hnp => exact absurd hnp h
```

逐項拆開：

1. 目標是型別 `p`，也就是要交出一個 `p` 的證明。
2. `h : ¬ p → False` 展開後是 `(p → False) → False`：它是一個函數，吃進「`¬ p` 的證明」，吐出 `False`。
3. `em p : p ∨ ¬ p` 是唯一使用的公理；`cases em p` 把證明分成兩條路。
4. 左路得到 `hp : p`，直接 `exact hp`，交回目標。
5. 右路得到 `hnp : ¬ p`，把它交給 `h` 會得到 `False`；`absurd hnp h` 則從一組矛盾產生任何型別，這裡正是目標 `p`。

兩條分支都產出型別為 `p` 的項，所以這個 `by` 區塊是一個合法的 `p` 證明。再看雙重否定消去 `dne`：

```lean
theorem dne {p : Prop} (h : ¬ ¬ p) : p := by
  refine by_contra fun hn => h ?_
  exact fun hp => hn hp
```

把 `?_` 填回去其實是 `by_contra (fun hn => h (fun hp => hn hp))`；而 `fun hp => hn hp` 就是 `hn`，所以整段可化簡成 `by_contra h`。這正是「形狀決定效力」：證明的力量來自型別的結構，證明項本身可以只是把函數傳來傳去。tactic 只是在幫我們把這個證明項寫出來。

---

## 2. 為什麼「那樣」就算證明完畢？

### 2.1 形式語句先把「到底在證什麼」固定下來

Lean 只對你寫下的 `theorem` 型別負責。例如 `Minilib/Geometry.lean` 裡的畢氏定理不是一句模糊的「三角形三邊平方和」，而是：

```lean
theorem pythagoras (p q r : Point) (h : dot (subP p q) (subP r q) = 0) :
    distSq p r = distSq p q + distSq q r
```

`Point` 是 `Real × Real`，`distSq` 是座標距離平方，`h` 是「兩個差向量內積為 0」的明確假設。Lean 證的是：在這個座標模型中，若這兩個向量垂直，則距離平方相加。拿掉 `h`，命題就變成假的，Lean 不會讓你證出來。

所以「看懂 Lean 證什麼」的第一步，是看懂型別簽名裡的參數、假設和定義，而不是只看定理名稱。形式化不是把課本句子原封不動搬進來，而是把它變成一個沒有模糊空間、可以檢查的句子。

### 2.2 tactic 是助手，kernel 才是裁判

在 Lean 裡，`by ...` 不是寫給人看、人覺得對就對。tactic 執行後會產生一個正式的證明項；這個項由 Lean 的 **kernel** 做型別檢查。`cases`、`rw`、`simp`、`grind` 等都是建構助手，不是最後的裁判。就算 tactic 很聰明，它產出的證明項仍然要通過 kernel。

這也是為什麼 Infoview 顯示「目前目標」這麼有用：它讓我們看到 tactic 每一步對目標做了什麼；但真正的完成判準仍然是 Lean 是否接受最後的證明項。`Examples/` 裡的每個 `example` 都一樣：能編譯通過，代表裡面的定理與證明項都被檢查過，所以這批範例同時是迴歸測試。

### 2.3 沒有 `sorry`，也沒有偷偷加公理

只有「編譯通過」還不夠。Lean 允許你寫 `sorry`，它會編譯成功但發出警告，並在系統裡放進一個 `sorryAx`；它的型別可以是任何命題，所以任何東西都能「證明」。同樣地，隨手寫 `axiom cheat : False` 也會編譯成功。

因此完整判準還要加上：

- 沒有未關閉的目標，也沒有 `sorry`；
- 沒有白名單以外的公理；
- 定義不能是循環的：遞迴定義要終止，歸納型別要通過嚴格正性檢查。

第三點也接上書裡談的自指危險。像下面這個例子：

```lean
inductive V : Type
  | mk : (V → Prop) → V
```

會因為 `V` 出現在箭頭左邊（負位置）被 kernel 拒絕；羅素悖論想偷渡進來的那種「可以包含自己的全集」，在型別系統這一關就走不通。

### 2.4 公理透明：知道定理「相對於什麼」成立

Lean 並不是從虛無中變出數學真理，它證明的是**相對於定義與公理的條件式結論**。`lean-minilib` 把這條邊界攤開來看：

- Lean core 的標準公理（白名單中）：`propext`、`Quot.sound`、`Classical.choice`；
- 本庫新增的 `axiom` 只有四條：邏輯的排中律 `em`，以及實數層的 `Real`、`instLinearOrderedFieldReal`、`completeness`；
- `Group`、`Ring`、`Field`、`ProbSpace` 等類別的欄位不是偷偷藏起來的公理，而是該結構的**條件**：證明一個 `[Field F]` 下的定理，意思是「對所有滿足域公理的 `F` 都成立」。要用在具體型別上，還是得提供一個 `instance` 把欄位逐一證明出來。

每條定理都可以自己查依賴：

```lean
#print axioms Minilib.ProbSpace.p_compl
```

例如 `Minilib.ProbSpace.p_compl` 的依賴包含 `propext`、`Minilib.Real`、`Minilib.em`、`instLinearOrderedFieldReal`、`Quot.sound`，但沒有 `Minilib.completeness`——不是每條實數定理都用到完備性，依賴會誠實反映。`grind` 這類 tactic 也可能引入 core 的 `Classical.choice`，所以要看 `#print axioms`，而不是只看 tactic 名稱。

這也回答了一個常見疑問：「有公理算不算作弊？」——只要公理是公開的、數量少、而且能用 `#print axioms` 追蹤，就不算偷藏；它把信任集中到少數假設上。Lean 不證明這些公理本身為真，也不能在同一個系統裡證明自己的公理一致；這是形式化方法的邊界，但也正因為邊界看得見，整件事才可檢查。

### 2.5 可重現的「完畢」清單

| 判準 | 在本專案中如何被檢查 |
|---|---|
| 語句完整、沒有意外自由變數 | `theorem` 型別簽名；檔案設定 `set_option autoImplicit false` |
| 沒有未解目標 | `lake build` 進行 elaboration 與 kernel 檢查 |
| 沒有 `sorry`／白名單外公理 | `scripts/AxiomAudit.lean`，CI 每次執行，違規就失敗 |
| 依賴可追蹤 | `#print axioms`、`scripts/AxiomAudit.lean` |
| 從乾淨環境也能重驗 | GitHub Actions：`lake build`、公理稽核、文件同步檢查、可讀性檢查 |

當這張表上的條件都成立時，「那樣就算證明完畢」指的就是：這個形式命題有一個通過約定檢查方式的證明項，而且它的依賴沒有黑箱。

---

## 3. 三個實作現場

### 3.1 集合：零公理層與「零成本定理」

`Minilib/Set.lean` 把集合定義成謂詞：

```lean
abbrev Set (α : Type u) := α → Prop

theorem ext {s t : Set α} (h : ∀ a, a ∈ s ↔ a ∈ t) : s = t := by
  apply funext
  intro a
  exact propext (h a)

theorem mem_union {s t : Set α} {a : α} : a ∈ s ∪ t ↔ a ∈ s ∨ a ∈ t := Iff.rfl

theorem union_compl (s : Set α) : s ∪ compl s = univ :=
  ext fun a => ⟨fun _h => trivial, fun _ => em (a ∈ s)⟩
```

幾個值得注意的點：

- `a ∈ s` 展開就是 `s a`；`mem_union` 兩邊在展開 `union` 後是同一個命題，所以只需 `Iff.rfl`。書裡把這種稱為**零成本定理**：不是沒有證明，而是定義已經把答案含在裡面，kernel 只需要展開定義並比對。如果定義改錯，`Iff.rfl` 就會立刻失敗。
- `ext` 看起來很神奇，但它用的是 Lean core 的 `funext` 與 `propext`：`funext` 把「兩個函數逐點相等」變成函數相等，`propext` 把「兩個命題互相等價」變成命題相等。`Set` 層自己沒有新增集合論公理；`#print axioms` 可能會看到 core 的 `propext` 與 `Quot.sound`（`funext` 由後者導出），那是 core 的依賴，不是又多了一條 ZFC 公理。
- `union_compl` 需要 `em (a ∈ s)` 才能決定 `a` 屬不屬於 `s`。集合層雖然是零新增公理層，卻仍有一條接縫連到邏輯層的排中律；書裡說「需要排中律的地方都被標出來」，這裡就是一個實際例子。
- `Logic.lean` 裡的 `russell` 不是一個矛盾證明，而是一條定理：`¬ ∃ s, ∀ x, r x s ↔ ¬ r x x`。它說明在這個型別系統裡，沒有一個集合能同時扮演那個自指的反對角線集合；這不是靠補一條集合論公理，而是靠型別分層、宇宙與正性檢查擋住。

### 3.2 幾何：`pythagoras` 證的是座標模型裡的距離平方

```lean
def Point := Real × Real

noncomputable def distSq (p q : Point) : Real :=
  sq (p.1 - q.1) + sq (p.2 - q.2)

noncomputable def dot (u v : Point) : Real :=
  u.1 * v.1 + u.2 * v.2
```

畢氏定理的程式碼：

```lean
theorem pythagoras (p q r : Point) (h : dot (subP p q) (subP r q) = 0) :
    distSq p r = distSq p q + distSq q r := by
  have hcomp : subP p r = subP p q + pneg (subP r q) := by
    show (p.1 - r.1, p.2 - r.2)
        = ((p.1 - q.1) - (r.1 - q.1), (p.2 - q.2) - (r.2 - q.2))
    rw [sub_sub_sub_cancel_right, sub_sub_sub_cancel_right]
  rw [distSq_eq_dot_self p r, hcomp,
    dot_add_pneg_self (subP p q) (subP r q) h,
    distSq_eq_dot_self p q, distSq_comm q r, distSq_eq_dot_self r q]
```

這裡有幾件事同時發生：

- 定理說的是 `distSq`（距離平方），不是距離 `dist`。以距離平方表達，大部分定理只需要有序域代數，不必先處理平方根；而平方根的存在性在 `Minilib` 中要靠實數完備性（中間值定理）才得到。這是很典型的設計取捨：先定義一個足夠使用、公理依賴較少的版本。
- 證明主體其實是向量代數：把 `p − r` 寫成 `(p − q) − (r − q)`，展開內積；垂直假設 `h` 讓交叉項消失。`distSq_eq_dot_self` 只是一個 `rfl` 的定義展開。
- 它沒有用到圖形、角度或「物理上的三角形」。Lean 證的是「在這個座標模型與這些定義下，若內積條件成立，則距離平方相加」。這正是形式化的精確與邊界：Lean 對型別完全精確，但使用者仍要自己確認這個型別就是自己想要的數學陳述。

### 3.3 機率與全庫稽核：公理是規格，稽核是驗收

機率空間在 `Minilib/Prob.lean` 中是類別，欄位就是有限可加機率公理：

```lean
class ProbSpace (Ω : Type) where
  P : Set Ω → Real
  p_nonneg : ∀ s : Set Ω, 0 ≤ P s
  p_empty : P ∅ = 0
  p_full : P univ = 1
  p_add : ∀ s t : Set Ω, Set.Disjoint s t → P s + P t = P (s ∪ t)
```

所有定理都必須對「任意一個滿足這些欄位的 `ProbSpace`」成立。而 `Minilib/DiscreteProb.lean` 裡的 `uniformProbSpace` 用非空列表上的計數比例 `P(s) = #{x ∈ xs | s x} / |xs|` 真的造出一個 `ProbSpace` 實例，證明這五個欄位不是互相矛盾的空中樓閣，至少有這個具體模型（在列表與實數的既有假設下）。這也讓「對所有 `ProbSpace` 成立」的定理不會因為空模型而變成空談。

整庫的驗收則靠 `scripts/AxiomAudit.lean`：

```lean
def allowedAxioms : List Name :=
  [``propext, ``Quot.sound, ``Classical.choice,
   `Minilib.em, `Minilib.Real, `Minilib.instLinearOrderedFieldReal, `Minilib.completeness]

-- 對 Minilib 命名空間下每個常數（定理、定義、實例、結構、公理）：
let axs ← liftCoreM <| collectAxioms name
for a in axs do
  unless allowedAxioms.contains a do bad := bad.push (name, a)

if bad.isEmpty then
  logInfo "✔ 無 sorryAx、無白名單外公理"
else
  throwError "公理稽核失敗：{bad.size} 處違規"
```

`collectAxioms` 會沿著宣告的依賴往下收集所有公理；只要出現 `sorryAx` 或白名單外的名稱，稽核就失敗。白名單是「Lean core 三條＋本庫四條」，不是臨時放行。CI 也把 `lake build`、這個稽核、`gen_theorems.py --check` 和 `scripts/budget.sh` 串在一起：前兩者管證明與規格，後兩者管文件同步與可讀性。整個函式庫的「證明完畢」不是靠人眼掃過，而是每次改動都重新算一遍。

---

## 4. 把書裡的觀點接回來

讀完 Lean 的程式碼再回頭看《邏輯：從命題到形式化》的觀點，我會把重點整理成幾條：

1. **邏輯研究形式，不是研究句子的內容。** 所以 Lean 只檢查型別與推導形狀；證明 `pythagoras` 不需要相信圖畫，只需要型別與推導正確。這也說明為什麼 `mem_union` 可以長得「幾乎沒有證明」——因為形狀在定義展開後已經相同。
2. **「證明的意義」隨邏輯系統而變。** 命題邏輯用真值表，一階邏輯用模型滿足，類型理論用型別檢查與歸納。Lean 屬於後者；因此不要把 Lean 的通過想成「真值表全部為真」，它是「存在一個型別正確的證明項」。
3. **自指危險，型別系統是防線。** 書裡從羅素悖論講到型別分層；在 `Minilib` 裡，`Set α := α → Prop` 讓 `R ∈ R` 連語句都不合法，宇宙分層讓「所有集合的集合」住到更高一層，嚴格正性檢查擋住自指歸納型別。
4. **公理越少，信任面越小；接縫要標出來。** `em` 是邏輯層唯一公開的經典邏輯假設；`demorgan_or` 不用它，`demorgan_and`、`not_forall`、`union_compl` 用它。看懂哪些定理需要經典邏輯，本身就是「看懂 Lean 證了什麼」的一部分。
5. **公理透明是承諾，不是裝飾。** 這個函式庫的設計原則——不依賴 Mathlib、公理透明、分層依賴——讓整個庫小到可以讀、依賴關係可以畫成圖、每條定理可以用 `#print axioms` 查。公理透明不是把公理藏起來，而是把「我信任了哪些前提」縮到最小且寫在明處。
6. **從「信任」到「保證」。** 書的結語說，邏輯的價值不在證明更多，而在排除錯誤；若能把「我確定這是對的」變成「這是機器檢查過的」，就從一種信任變成一種保證。我認為還要補一句：這種保證是相對於形式語句與公開公理的保證，所以人仍然要負責確認形式化沒有把原意偷換掉。

---

## 5. 想自己確認時

```bash
cd lean-minilib
lake build
lake env lean scripts/AxiomAudit.lean
```

或開一個 Lean 檔，直接查詢依賴：

```lean
import Minilib

#print axioms Minilib.ProbSpace.p_compl
#print axioms Minilib.Point.pythagoras
#check Minilib.Set.ext
```

想邊看邊輸入，可以用 VS Code 安裝 Lean 4 擴充套件，打開 `Minilib/*.lean`；游標停在證明中的任一位置，Infoview 會顯示目前的目標與假設。這些都是我理解「Lean 證明是一個可檢查物件」時最直接的入口。

---

## 6. 我的使用心得：從「原來有 Lean」到「做中學的多種樣態」

我一開始最大的認知其實很簡單：**原來有 Lean 這個工具存在**。以前我會把「證明」想成紙上的推理、老師的批改或讀者的相信；接觸 Lean 之後才看到，證明可以是一個具體的、可被 kernel 檢查的物件。當 `by_contra` 的兩個分支都回傳型別為 `p` 的項，當 `#print axioms` 把一個定理依賴的公理逐一列出來，我對「這樣就算證完了」的感覺就從「應該是對的」變成「任何願意檢查的人都可以重跑一次」。

第二個認知是關於工具本身：**如果廣泛認識相關領域的環境與既有工具，就足以把這些工具結合出方便的學習工具；這個方法或許在其他地方也有異曲同工之處。** 在 HW13 裡，真正陪我學習的不是單一檔案，而是好多層東西的組合：

- Lean 的 kernel 和型別系統，負責定義「什麼算合法證明」；
- VS Code 的 Lean 4 擴充套件與 Infoview，讓我停在一個 tactic 上時，就能看到當下的目標和假設，像即時除錯器；
- `Examples/` 裡每個可編譯的 `example`，是可執行的筆記，也是回歸測試；
- `#print axioms` 和 `scripts/AxiomAudit.lean`，把「我還能信任什麼」變成可以查詢的清單；
- 分層依賴關係與自動生成的定理總覽，把散落的定理變成地圖；
- GitHub Actions，讓每次修改都能重驗。

把這個想法往外推一點，會發現「組合成學習工具」不是 Lean 獨有。學語言可以是字典、分級讀物、間隔複習和錄音回聽的組合；學樂器可以是樂譜、節拍器、錄影和老師回饋的組合；回看這門課的其他作業，也像是在把 curl、Docker、Cloudflare、PyPI、網頁書等既有工具重新組合成可以動的成品。重點往往不是發明一個新工具，而是知道有哪些零件、每個零件負責什麼，然後把它們接成一個能立即回饋的環境。

這也讓我認識到**做中學的多種樣態**：

1. **直接動手做**：自己敲 tactic、看編譯錯誤、修正目標；錯誤訊息就是最快的老師。
2. **拆開來讀**：像前面追蹤 `by_contra`、`dne`、`and_comm` 的變數綁定，把 tactic 背後的 `fun`、pair、`cases` 一層層拆成證明項。看懂「誰生下哪個變數、交給了誰」，比背 tactic 名稱更接近理解。
3. **故意弄壞再修**：把 `pythagoras` 的垂直條件拿掉、把 `demorgan_and` 裡的 `em` 拿掉、或故意放一個 `sorry` 再跑稽核。當 Lean 拒絕或稽核失敗時，反而第一次真正看懂某條假設或公理為什麼在那裡。
4. **用查詢工具學**：`#print axioms`、`#check`、Infoview 和依賴圖不只是附屬功能，它們本身就是另一種閱讀方式：從「這個定理靠什麼成立」反推整體結構。
5. **從使用者變成編輯者**：把數學觀點、Lean 版本和例子編排成可讀的教材，把定理總覽自動生成，把例子變成測試。當我試著向別人排列「先看什麼、再看什麼」，才發現自己哪裡其實還沒懂。

所以，對我來說，Lean 不只是一個新的證明工具，也不只是「又一個要學的語法」。它讓我看到：當我願意認識整個環境、理解既有工具的角色，再把它們組合起來，學習本身就可以被設計成一個可操作、可檢查、可重跑的過程。最初「原來有 Lean 這個工具存在」的驚訝，最後變成對做中學的體會——而做中學，原來可以有很多種樣態。
