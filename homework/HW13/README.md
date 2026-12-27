# HW13：Lean 證明什麼？為什麼那樣就算證明完畢？

[`lean-minilib`](lean-minilib/) 是一個不依賴 Mathlib 的 Lean 4 迷你數學函式庫，約 13,000 行、1,200 個宣告，涵蓋邏輯、集合、數論、代數、分析、拓撲、幾何、機率等領域的骨幹定理。

- 專案說明：[lean-minilib/README.md](lean-minilib/README.md)
- 上游專案：<https://github.com/ccc-lean/lean-minilib>
- 主要觀點來源：《[現代形式化驗證工程實戰：從系統建模、SMT 求解到硬體與安全關鍵系統](https://cccbook.github.io/cccbook2026/%E9%9B%BB%E8%85%A6/%E6%95%B8%E5%AD%B8/%E5%BD%A2%E5%BC%8F%E5%8C%96%E9%A9%97%E8%AD%89/)》

> **最短的回答**
>
> Lean 證明的是：在明確定義與公理之上，一個形式命題的型別可以被某個證明項（term）建構出來。
> 而「證明完畢」不是因為看起來有道理，而是因為：證明項通過 kernel 的型別檢查、沒有 `sorry`、而且依賴的公理全部在公開白名單內。這對應書中所說的 **L3 邏輯完整性**；至於它是否足以代表真實系統正確，還要看規格與模型是否有效（L4）——後文會回到這條邊界。以下先用 `lean-minilib` 的實際程式碼說明前半句話的每一部分。

---

## 1. Lean 證明什麼？命題是型別，證明是項

書中 1.1 節把形式化驗證定義為：把系統行為與需求寫成數學語言（規格），再用數學推理或窮舉演算法，證明或推翻兩者之間的關係。1.2 節進一步說明互動式證明的核心是「型別即規格、函數即證明」：證明的每一步都是受信任核心（trusted kernel）可以重放的推導規則。Lean 採用的正是這條路線，也就是常說的 **Curry–Howard**：命題是型別，證明是那個型別的項。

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

書中 1.1 節用三個層次描述驗證：**規格**（系統應該如何）、**模型或實作**（系統實際如何）、**證明**（兩者之間的邏輯橋樑）。Lean 只對你寫下的 `theorem` 型別負責，而這個型別就是 Lean 裡的規格。例如 `Minilib/Geometry.lean` 裡的畢氏定理不是一句模糊的「三角形三邊平方和」，而是：

```lean
theorem pythagoras (p q r : Point) (h : dot (subP p q) (subP r q) = 0) :
    distSq p r = distSq p q + distSq q r
```

`Point` 是 `Real × Real`，`distSq` 是座標距離平方，`h` 是「兩個差向量內積為 0」的明確假設。Lean 證的是：在這個座標模型中，若這兩個向量垂直，則距離平方相加。拿掉 `h`，命題就變成假的，Lean 不會讓你證出來。

所以「看懂 Lean 證什麼」的第一步，是看懂型別簽名裡的參數、假設和定義，而不是只看定理名稱。形式化不是把課本句子原封不動搬進來，而是把它變成一個沒有模糊空間、可以檢查的句子。

### 2.2 tactic 是助手，kernel 才是裁判

書中 1.2 節描述互動式證明的分工：人類處理策略性決策，自動化 tactic 處理例行子目標；證明的每一步都是受信任核心可以重放的推導規則。在 Lean 裡，`by ...` 不是寫給人看、人覺得對就對：tactic 執行後會產生一個正式的證明項，這個項由 Lean 的 **kernel** 做型別檢查。`cases`、`rw`、`simp`、`grind` 等都是建構助手，不是最後的裁判。就算 tactic 很聰明，它產出的證明項仍然要通過 kernel 重放。

這也是為什麼 Infoview 顯示「目前目標」這麼有用：它讓我們看到 tactic 每一步對目標做了什麼；但真正的完成判準仍然是 Lean 是否接受最後的證明項。`Examples/` 裡的每個 `example` 都一樣：能編譯通過，代表裡面的定理與證明項都被檢查過，所以這批範例同時是迴歸測試。

### 2.3 沒有 `sorry`，也沒有偷偷加公理

只有「編譯通過」還不夠。Lean 允許你寫 `sorry`，它會編譯成功但發出警告，並在系統裡放進一個 `sorryAx`；它的型別可以是任何命題，所以任何東西都能「證明」。同樣地，隨手寫 `axiom cheat : False` 也會編譯成功。

因此完整判準還要加上：

- 沒有未關閉的目標，也沒有 `sorry`；
- 沒有白名單以外的公理；
- 定義不能是循環的：遞迴定義要終止，歸納型別要通過嚴格正性檢查。

第三點是型別系統的健全性條件：自指不能毫無限制地溜進來。像下面這個例子：

```lean
inductive V : Type
  | mk : (V → Prop) → V
```

會因為 `V` 出現在箭頭左邊（負位置）被 kernel 拒絕；羅素悖論想偷渡進來的那種「可以包含自己的全集」，在型別系統這一關就走不通。

### 2.4 公理透明：知道定理「相對於什麼」成立

書中 1.3 節把「一旦出錯，整個驗證結論就失效」的那組組件稱為**可信計算邊界（TCB）**：邊界越小，需要的信任假設越少。Lean 並不是從虛無中變出數學真理，它證明的是**相對於定義與公理的條件式結論**；在這套驗證裡，kernel 的型別檢查與下面列出的公理，就是我們實際信任的邊界。tactic、自動化與編輯器讓證明更好寫，但最後都交給 kernel 重放。`lean-minilib` 把這條邊界攤開來看：

- Lean core 的標準公理（白名單中）：`propext`、`Quot.sound`、`Classical.choice`；
- 本庫新增的 `axiom` 只有四條：邏輯的排中律 `em`，以及實數層的 `Real`、`instLinearOrderedFieldReal`、`completeness`；
- `Group`、`Ring`、`Field`、`ProbSpace` 等類別的欄位不是偷偷藏起來的公理，而是該結構的**條件**：證明一個 `[Field F]` 下的定理，意思是「對所有滿足域公理的 `F` 都成立」。要用在具體型別上，還是得提供一個 `instance` 把欄位逐一證明出來。

每條定理都可以自己查依賴：

```lean
#print axioms Minilib.ProbSpace.p_compl
```

例如 `Minilib.ProbSpace.p_compl` 的依賴包含 `propext`、`Minilib.Real`、`Minilib.em`、`instLinearOrderedFieldReal`、`Quot.sound`，但沒有 `Minilib.completeness`——不是每條實數定理都用到完備性，依賴會誠實反映。`grind` 這類 tactic 也可能引入 core 的 `Classical.choice`，所以要看 `#print axioms`，而不是只看 tactic 名稱。

這也回答了一個常見疑問：「有公理算不算作弊？」——只要公理是公開的、數量少、而且能用 `#print axioms` 追蹤，就不算偷藏；它把信任集中到少數假設上。Lean 不證明這些公理本身為真，也不能在同一個系統裡證明自己的公理一致；kernel 本身的正確性也屬於這個信任邊界。這是形式化方法的限制，但也正因為邊界看得見，整件事才可檢查。

### 2.5 可重現的「完畢」清單

| 判準 | 在本專案中如何被檢查 |
|---|---|
| 語句完整、沒有意外自由變數 | `theorem` 型別簽名；檔案設定 `set_option autoImplicit false` |
| 沒有未解目標 | `lake build` 進行 elaboration 與 kernel 檢查 |
| 沒有 `sorry`／白名單外公理 | `scripts/AxiomAudit.lean`，CI 每次執行，違規就失敗 |
| 依賴可追蹤 | `#print axioms`、`scripts/AxiomAudit.lean` |
| 前提不是空洞的 | `uniformProbSpace` 提供 `ProbSpace` 的具體模型；`pythagoras` 可由座標實例滿足；其餘定理的前提可滿足性仍需逐一確認 |
| 從乾淨環境也能重驗 | GitHub Actions：`lake build` 與 `scripts/AxiomAudit.lean` |

當這張表上的條件都成立時，「那樣就算證明完畢」指的就是：這個形式命題有一個通過 kernel 檢查的證明項，而且它的依賴沒有黑箱。書中把「全稱命題被證明」列為 **L3 邏輯完整性**；若要達到 **L4 端到端可信**，還要確認規格忠實表達需求、模型有效、前提不是空洞，以及工具鏈的信任假設成立。

---

## 3. 三個實作現場

### 3.1 集合：謂詞定義與 `Iff.rfl`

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

- `a ∈ s` 展開就是 `s a`；`mem_union` 兩邊在展開 `union` 後是同一個命題，所以只需 `Iff.rfl`。這看起來像「沒有證明」，其實 kernel 仍要展開定義、確認兩邊型別相同；定義一改，`Iff.rfl` 就會立刻失敗。
- `ext` 看起來很神奇，但它用的是 Lean core 的 `funext` 與 `propext`：`funext` 把「兩個函數逐點相等」變成函數相等，`propext` 把「兩個命題互相等價」變成命題相等。`Set` 層自己沒有新增集合論公理；`#print axioms` 可能會看到 core 的 `propext` 與 `Quot.sound`（`funext` 由後者導出），那是 core 的依賴，不是又多了一條 ZFC 公理。
- `union_compl` 需要 `em (a ∈ s)` 才能決定 `a` 屬不屬於 `s`。集合層雖然沒有新增公理，卻仍有一條接縫連到邏輯層的排中律；這也對應書中所說：驗證結果總是相對於它所使用的假設。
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

`collectAxioms` 會沿著宣告的依賴往下收集所有公理；只要出現 `sorryAx` 或白名單外的名稱，稽核就失敗。白名單是「Lean core 三條＋本庫四條」，不是臨時放行。CI 也把 `lake build` 與這個稽核串在一起，每次改動都重新檢查編譯與公理依賴。整個函式庫的「證明完畢」不是靠人眼掃過，而是每次改動都重新算一遍。

---

## 4. 把書中的觀點接回來

讀完 Lean 的程式碼，再回頭看《[現代形式化驗證工程實戰：從系統建模、SMT 求解到硬體與安全關鍵系統](https://cccbook.github.io/cccbook2026/%E9%9B%BB%E8%85%A6/%E6%95%B8%E5%AD%B8/%E5%BD%A2%E5%BC%8F%E5%8C%96%E9%A9%97%E8%AD%89/)》1.1–1.3 節，我會把「Lean 證了什麼、為什麼算證完」整理成六點：

1. **證明是相對於規格的。** 書中把形式化驗證拆成規格（應該如何）、模型或實作（實際如何）、證明（兩者之間的邏輯橋樑）三層，並直言「規格錯了，證明再漂亮也沒有意義」。在 Lean 裡，定理的型別就是規格：`pythagoras` 只說在 `Point`、`distSq`、`dot` 這些定義下，若 `dot (subP p q) (subP r q) = 0`，則平方距離相加。它沒有證明「所有幾何學的畢氏定理」，而是證明了這個明確陳述。看懂型別，才知道 Lean 到底證了什麼。
2. **測試給的是存在性，形式化驗證追求全稱。** 書中 1.1 節說，測試找到一個反例可以證明系統有錯，但找不到反例什麼也沒證明；形式化驗證則要對所有輸入或行為成立。Lean 的 `pythagoras` 對任意 `p q r` 與任意滿足條件的假設都成立，不是抽查了幾組座標；`by_contra` 證的是所有命題 `p`，不是某幾個例子。這也是為什麼一條通過 kernel 的定理，比大量通過的測試更接近「全稱保證」。
3. **在三大路線裡，Lean 走的是互動式證明（ITP）。** 書中 1.2 節把模型檢測（窮舉有限狀態、找反例軌跡）、ATP／SMT（把驗證條件交給求解器，在可判定片段內回答 SAT／UNSAT）與 ITP（人類引導策略，證明每一步由受信任核心重放）放在一起比較。Lean 的主要路線是 ITP：即使 tactic 內部做了算術或搜尋，最後仍要產出由 kernel 檢查的證明項，而不是只回報 SAT／UNSAT。人負責策略與引理，例行子目標交給 tactic，最後的裁判是 kernel。
4. **「那樣」算完成，是因為 kernel 重放了整個證明項。** 書中 1.2 節和 1.3 節用「小型可信核心」與 TCB 說明：互動式證明的信任集中在一個很小的核心，只要核心能重放每一步推導，複雜的 tactic 與自動化就不必全部相信。在 Lean 裡，tactic 只是把證明項寫出來；kernel 對照定理型別逐項檢查，`sorry` 會留下 `sorryAx`，白名單外的公理會被 `AxiomAudit.lean` 抓出來。這就是「不是看起來對，而是被檢查過」的具體含義。
5. **但規格空洞與模型有效性，是 kernel 不會替你擋的錯誤。** 書中 1.3 節說，規格可能空洞成立：前提永遠是假、量詞域是空的、事件從未觸發，形式上通過卻毫無資訊量；模型的抽象也可能漏掉真實行為，而抽象的正確性不在 TCB 裡。Lean 一樣有這個邊界：`ProbSpace` 的定理是對所有滿足欄位的空間成立，`uniformProbSpace` 至少示範了這個模型不是空談；`pythagoras` 也可由例如 `q = (0,0)`、`p = (1,0)`、`r = (0,1)` 滿足前提。若把前提寫成不可能成立，定理當然可以「證明」，但沒有用。這正是書中要求先檢查非空洞性、並確認模型忠實的原因。
6. **Lean 的 proof term 是 L3，端到端可信是 L4。** 書中 1.3 節把「全稱命題被證明」列為 L3 邏輯完整性，而 L4 還要連同工具與模型的有效性一起證明。這給了我一個精確的說法：Lean 讓我得到的是「相對於這個型別、這些定義、這些公開公理，且由 kernel 檢查過的證明項」——這已經足以說「形式命題證完了」；但若我要說「真實系統一定正確」，還要另外確認型別沒有偷換需求、前提可滿足、抽象模型有效，以及 kernel／公理／工具鏈的信任假設站得住腳。這不是削弱 Lean，而是把它的保證放回正確的位置。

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

我一開始最大的認知其實很簡單：**原來有 Lean 這個工具存在**。以前我會把「證明」想成紙上的推理、老師的批改或讀者的相信；接觸 Lean 之後才看到，證明可以是一個具體的、可被 kernel 檢查的物件。當 `by_contra` 的兩個分支都回傳型別為 `p` 的項，當 `#print axioms` 把一個定理依賴的公理逐一列出來，我對「這樣就算證完了」的感覺就從「應該是對的」變成「任何願意檢查的人都可以重跑一次」。讀了書中的 TCB 與 L3／L4 分級後，我更能說清楚「重跑一次」是在重跑什麼：我相信的是 kernel、型別規則與公開列出的公理；而要把這份保證對到真實系統，還要另外檢查規格與模型。

第二個認知是關於工具本身：**如果廣泛認識相關領域的環境與既有工具，就足以把這些工具結合出方便的學習工具；這個方法或許在其他地方也有異曲同工之處。** 在 HW13 裡，真正陪我學習的不是單一檔案，而是好多層東西的組合：

- Lean 的 kernel 和型別系統，負責定義「什麼算合法證明」；
- VS Code 的 Lean 4 擴充套件與 Infoview，讓我停在一個 tactic 上時，就能看到當下的目標和假設，像即時除錯器；
- `Examples/` 裡每個可編譯的 `example`，是可執行的筆記，也是回歸測試；
- `#print axioms` 和 `scripts/AxiomAudit.lean`，把「我還能信任什麼」變成可以查詢的清單；
- 模組分層與依賴關係，讓我知道每條定理站在哪些定義與公理上；
- GitHub Actions，讓每次修改都能重驗。

把這個想法往外推一點，會發現「組合成學習工具」不是 Lean 獨有。學語言可以是字典、分級讀物、間隔複習和錄音回聽的組合；學樂器可以是樂譜、節拍器、錄影和老師回饋的組合；回看這門課的其他作業，也像是在把 curl、Docker、Cloudflare、PyPI、網頁書等既有工具重新組合成可以動的成品。重點往往不是發明一個新工具，而是知道有哪些零件、每個零件負責什麼，然後把它們接成一個能立即回饋的環境。

這也讓我認識到**做中學的多種樣態**：

1. **直接動手做**：自己敲 tactic、看編譯錯誤、修正目標；錯誤訊息就是最快的老師。
2. **拆開來讀**：像前面追蹤 `by_contra`、`dne`、`and_comm` 的變數綁定，把 tactic 背後的 `fun`、pair、`cases` 一層層拆成證明項。看懂「誰生下哪個變數、交給了誰」，比背 tactic 名稱更接近理解。
3. **故意弄壞再修**：把 `pythagoras` 的垂直條件拿掉、把 `demorgan_and` 裡的 `em` 拿掉、或故意放一個 `sorry` 再跑稽核。當 Lean 拒絕或稽核失敗時，反而第一次真正看懂某條假設或公理為什麼在那裡。
4. **用查詢工具學**：`#print axioms`、`#check`、Infoview 和依賴圖不只是附屬功能，它們本身就是另一種閱讀方式：從「這個定理靠什麼成立」反推整體結構。
5. **從使用者變成編輯者**：把數學觀點、Lean 版本和例子編排成可讀的教材，把例子變成測試。當我試著向別人排列「先看什麼、再看什麼」，才發現自己哪裡其實還沒懂。

所以，對我來說，Lean 不只是一個新的證明工具，也不只是「又一個要學的語法」。它讓我看到：當我願意認識整個環境、理解既有工具的角色，再把它們組合起來，學習本身就可以被設計成一個可操作、可檢查、可重跑的過程。最初「原來有 Lean 這個工具存在」的驚訝，最後變成對做中學的體會——而做中學，原來可以有很多種樣態。
