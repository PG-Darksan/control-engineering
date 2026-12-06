/* ==========================================================================
   制御工学アトラス (Control Engineering Atlas) — Structured Curriculum Data
   ========================================================================== */

(function () {
  "use strict";

  const BLOCK_ELEMENTS = {
    r: {
      symbol: "r(t) / R(s)",
      name: "目標値（Reference / Setpoint）",
      role: "システムに達成させたい理想の軌道や設定値です。",
      formula: "例：ステップ目標 r(t) = r₀ · u(t),  R(s) = r₀ / s",
      examples: "エアコンの設定温度 24°C、クルーズコントロールの設定車速 100 km/h、ロボットアームの目標角度 90°"
    },
    sum: {
      symbol: "Σ（加え合わせ点）",
      name: "比較器・加え合わせ点（Summing Junction）",
      role: "目標値 r(t) とセンサ測定のフィードバック信号 y_m(t) の差分（負帰還）を計算して偏差を作る",
      formula: "e(t) = r(t) − H(s)y(t)   （単位負帰還なら e = r − y）",
      examples: "差動増幅回路（オペアンプ）、マイコン内の減算処理、蒸気機関の遠心調速機のリンク機構。"
    },
    e: {
      symbol: "e(t) / E(s)",
      name: "制御偏差（Tracking Error）",
      role: "「目標に対して今どれだけズレているか」を表す信号。フィードバック制御の目的は e(t) → 0 を素早く安定に保つこと",
      formula: "E(s) = S(s)R(s) − S(s)P(s)D(s),   S(s) = 1 / (1 + P(s)C(s))",
      examples: "目標温度と現在室温の差、レーン中央と車体位置の横ズレ量。"
    },
    C: {
      symbol: "C(s)",
      name: "制御器・コントローラ（Controller）",
      role: "偏差 e(t) から「アクチュエータをどれだけ動かすか」を計算する頭脳。PID制御・位相進み補償器・状態フィードバック則などを実装する",
      formula: "PID制御器：C(s) = Kp + Ki/s + Kd·s",
      examples: "産業用PLC、自動車ECU、ドローンのフライトコントローラ、サーボドライバ。"
    },
    u: {
      symbol: "u(t) / U(s)",
      name: "操作量・制御入力（Control Input）",
      role: "制御器が出力し、アクチュエータ経由で制御対象に働きかける物理量。実世界では必ず上下限（飽和制約）がある",
      formula: "U(s) = C(s)E(s)   （実機では u_min ≤ u(t) ≤ u_max）",
      examples: "モータ印加電圧、ヒーターのPWMデューティ比、エンジンのスロットル開度、ロケットの推力偏向角。"
    },
    d: {
      symbol: "d(t) / D(s)",
      name: "外乱（Disturbance）",
      role: "制御対象の振る舞いを乱す予測不能な外部要因。フィードバック制御は、この外乱の影響を自動で打ち消すためにある",
      formula: "外乱から出力への伝達関数：G_yd(s) = P(s) / (1 + P(s)C(s))",
      examples: "自動車への向かい風や上り坂、ドローンへの突風、部屋の窓開閉による外気流入、加工時の切削負荷。"
    },
    P: {
      symbol: "P(s)",
      name: "制御対象・プラント（Plant）",
      role: "制御したい物理システム本体。力学・電磁気・熱力学などの微分方程式から伝達関数 P(s) や状態方程式でモデル化する",
      formula: "例：ばね-マス-ダンパ系 P(s) = 1 / (ms² + cs + k)",
      examples: "ロボットマニピュレータ、化学反応槽、航空機機体、磁気浮上装置、電力系統。"
    },
    y: {
      symbol: "y(t) / Y(s)",
      name: "制御量・出力（Controlled Output）",
      role: "実際に思い通りにしたい物理的な結果",
      formula: "Y(s) = T(s)R(s) + S(s)P(s)D(s),   T(s) = PC / (1 + PC)",
      examples: "実際の室温、車速、衛星の姿勢角、ハードディスク磁気ヘッドの位置（ナノメートル精度）。"
    },
    H: {
      symbol: "H(s)",
      name: "検出器・センサ（Sensor / Feedback Path）",
      role: "出力 y(t) を測定して比較器へ戻す。センサには観測ノイズ n(t) や測定遅れが必ず混入するため、高周波ゲインとのトレードオフが生じる",
      formula: "理想センサでは H(s) = 1（単位フィードバック）",
      examples: "ロータリーエンコーダ、IMU（ジャイロ・加速度センサ）、熱電対、LiDAR・カメラ。"
    }
  };

  const LAPLACE_PAIRS = [
    {
      cat: "signal",
      name: "単位インパルス",
      time: "δ(t)",
      laplace: "1",
      note: "全周波数成分を均等に含む瞬間衝撃。応答がそのまま伝達関数になる"
    },
    {
      cat: "signal",
      name: "単位ステップ",
      time: "u(t) = 1  (t ≥ 0)",
      laplace: "1 / s",
      note: "目標値の急変を表す。制御性能（立ち上がり・オーバーシュート）評価の基本入力"
    },
    {
      cat: "signal",
      name: "単位ランプ",
      time: "t · u(t)",
      laplace: "1 / s²",
      note: "一定速度で動く目標への追従性能（速度偏差定数）を測る基本入力。"
    },
    {
      cat: "signal",
      name: "指数減衰関数",
      time: "e^(−at)",
      laplace: "1 / (s + a)",
      note: "実軸上の極 s = −a に対応。a > 0 なら減衰（安定）、a < 0 なら発散（不安定）。"
    },
    {
      cat: "signal",
      name: "正弦波",
      time: "sin(ωt)",
      laplace: "ω / (s² + ω²)",
      note: "虚軸上の共役極 s = ±jω に対応。減衰なしの持続振動（臨界安定）。"
    },
    {
      cat: "signal",
      name: "減衰正弦波",
      time: "e^(−σt) sin(ω_d t)",
      laplace: "ω_d / ((s + σ)² + ω_d²)",
      note: "複素共役極 s = −σ ± jω_d に対応。2次不足減衰系の振動応答の正体。"
    },
    {
      cat: "property",
      name: "時間微分（初期値0）",
      time: "df(t) / dt",
      laplace: "s F(s) − f(0)",
      note: "微分が「× s」の掛け算に変わる。微分方程式が代数方程式になる、ラプラス変換の最大の利点"
    },
    {
      cat: "property",
      name: "時間積分",
      time: "∫₀ᵗ f(τ) dτ",
      laplace: "F(s) / s",
      note: "積分が「÷ s」になる。原点極 s = 0 を持つ積分器は定常偏差をゼロにする鍵"
    },
    {
      cat: "property",
      name: "時間遅れ（無駄時間）",
      time: "f(t − L) · u(t − L)",
      laplace: "e^(−Ls) F(s)",
      note: "通信遅延や配管輸送遅れ。ゲインは変えずに位相だけを −ωL 遅らせ、安定性を損なう"
    },
    {
      cat: "property",
      name: "畳み込み定理",
      time: "(g * u)(t)",
      laplace: "G(s) · U(s)",
      note: "時間領域の複雑な畳み込み積分が、s領域では単なる積になる。ブロック直列結合の根拠"
    },
    {
      cat: "property",
      name: "最終値定理",
      time: "lim_{t→∞} f(t)",
      laplace: "lim_{s→0} s F(s)",
      note: "定常偏差の計算に必須。※sF(s) のすべての極が左半平面（安定）のときのみ成立"
    },
    {
      cat: "property",
      name: "初期値定理",
      time: "lim_{t→0+} f(t)",
      laplace: "lim_{s→∞} s F(s)",
      note: "入力直後の初期挙動（ジャンプや初期傾き）を s領域から即座に把握できる"
    }
  ];

  const SECOND_ORDER_PRESETS = [
    { id: "fast", label: "不足減衰 (ζ=0.40)", zeta: 0.4, wn: 3.0, zeroMode: "none", zeroVal: 4.0 },
    { id: "optimal", label: "バタワース (ζ=0.707)", zeta: 0.707, wn: 3.0, zeroMode: "none", zeroVal: 4.0 },
    { id: "critical", label: "臨界減衰 (ζ=1.00)", zeta: 1.0, wn: 3.0, zeroMode: "none", zeroVal: 4.0 },
    { id: "over", label: "過減衰 (ζ=1.60)", zeta: 1.6, wn: 3.0, zeroMode: "none", zeroVal: 4.0 },
    { id: "undamped", label: "持続振動 (ζ=0.00)", zeta: 0.0, wn: 3.0, zeroMode: "none", zeroVal: 4.0 },
    { id: "unstable", label: "不安定発散 (ζ=−0.15)", zeta: -0.15, wn: 2.5, zeroMode: "none", zeroVal: 4.0 },
    { id: "nmp", label: "逆応答（RHP零点）", zeta: 0.65, wn: 2.8, zeroMode: "rhp", zeroVal: 2.0 }
  ];

  const ROUTH_PRESETS = [
    { id: "stable", label: "安定な3次系", a3: 1, a2: 6, a1: 11, a0: 6 },
    { id: "marginal", label: "臨界安定（虚軸極）", a3: 1, a2: 2, a1: 4, a0: 8 },
    { id: "unstable2", label: "不安定（RHP極 2個）", a3: 1, a2: 2, a1: 3, a0: 10 },
    { id: "unstable1", label: "符号反転（RHP極 1個）", a3: 1, a2: 3, a1: 2, a0: -5 }
  ];

  const ROOT_LOCUS_PLANTS = {
    second: {
      name: "2次積分系  G(s) = 1 / [s(s + 2)]",
      formula: "L(s) = K / (s² + 2s)",
      num: [1],
      den: [1, 2, 0],
      openPoles: [{ re: 0, im: 0 }, { re: -2, im: 0 }],
      openZeros: [],
      kMax: 20,
      kDefault: 2.5,
      kCrit: null,
      insight: "2次系では漸近線が ±90°（Re = −1）に伸びるため、K を大きくしても理論上は常に安定（ただし減衰比 ζ が低下し振動的になる）"
    },
    third: {
      name: "3次系  G(s) = 1 / [s(s + 1)(s + 4)]",
      formula: "L(s) = K / (s³ + 5s² + 4s)",
      num: [1],
      den: [1, 5, 4, 0],
      openPoles: [{ re: 0, im: 0 }, { re: -1, im: 0 }, { re: -4, im: 0 }],
      openZeros: [],
      kMax: 35,
      kDefault: 6.0,
      kCrit: 20.0,
      insight: "相対次数 3 のため漸近線が ±60° で右半平面へ張り出す。ラウス判別より K_cr = 20 で虚軸 s = ±j2 を横切り、K > 20 で不安定発散する"
    },
    lead: {
      name: "PD零点付加  G(s) = (s + 2) / [s(s + 1)(s + 4)]",
      formula: "L(s) = K(s + 2) / (s³ + 5s² + 4s)",
      num: [1, 2],
      den: [1, 5, 4, 0],
      openPoles: [{ re: 0, im: 0 }, { re: -1, im: 0 }, { re: -4, im: 0 }],
      openZeros: [{ re: -2, im: 0 }],
      kMax: 35,
      kDefault: 8.0,
      kCrit: null,
      insight: "左半平面に零点 s = −2（微分制御・位相進み補償に相当）を加えると、根軌跡全体が左へ引き寄せられ、高ゲインでも不安定化しない"
    },
    flex: {
      name: "振動モード系  G(s) = 1 / [(s + 1)(s² + 2s + 5)]",
      formula: "L(s) = K / (s³ + 3s² + 7s + 5)",
      num: [1],
      den: [1, 3, 7, 5],
      openPoles: [{ re: -1, im: 0 }, { re: -1, im: 2 }, { re: -1, im: -2 }],
      openZeros: [],
      kMax: 30,
      kDefault: 4.0,
      kCrit: 16.0,
      insight: "柔軟構造物や共振を持つアクチュエータのモデル。複素共役極が虚軸に近いため、K_cr = 16 で素早く右半平面へ抜ける"
    }
  };

  const FREQ_PRESETS = {
    integrator_lag: {
      name: "積分＋2次遅れ（標準サーボ系）",
      desc: "L(s) = K · ωn² / [s(s² + 2ζωn s + ωn²)] · e^(−Ls)",
      type: "int2",
      K: 1.5,
      wn: 4.0,
      zeta: 0.55,
      delay: 0.0,
      lead: false
    },
    second_order: {
      name: "2次共振系（ばね-マス-ダンパ）",
      desc: "L(s) = K · ωn² / (s² + 2ζωn s + ωn²) · e^(−Ls)",
      type: "ord2",
      K: 2.5,
      wn: 3.0,
      zeta: 0.25,
      delay: 0.0,
      lead: false
    },
    deadtime: {
      name: "無駄時間プロセス（化学プラント・熱制御）",
      desc: "L(s) = K / (s / ωn + 1) · e^(−Ls)  — 遅延が位相を急降下させる",
      type: "first_delay",
      K: 2.2,
      wn: 2.0,
      zeta: 0.7,
      delay: 0.55,
      lead: false
    },
    lead_comp: {
      name: "位相進み補償付きサーボ系",
      desc: "位相進み補償 (1 + 0.60s)/(1 + 0.12s) で位相余裕を大幅回復",
      type: "int2",
      K: 2.0,
      wn: 4.5,
      zeta: 0.5,
      delay: 0.0,
      lead: true
    }
  };

  const PID_PLANTS = {
    servo: {
      name: "DCサーボモータ（位置制御）",
      desc: "慣性 J と粘性摩擦を持つ2次サーボ系。素早い追従とオーバーシュート抑制が課題",
      equation: "P(s) = 1 / (0.25s² + 0.7s + 1)",
      a2: 0.25, a1: 0.7, a0: 1.0, gain: 1.0, delay: 0.0, uMax: 12, tEnd: 10,
      presets: {
        p_only: { kp: 3.0, ki: 0.0, kd: 0.0, label: "Pのみ（定常偏差残存）" },
        pi:     { kp: 2.4, ki: 2.2, kd: 0.0, label: "PI制御（偏差ゼロ）" },
        opt:    { kp: 4.2, ki: 3.8, kd: 1.05, label: "最適PID" },
        zn:     { kp: 6.5, ki: 8.0, kd: 1.3, label: "強ゲイン（Z-N風）" },
        osc:    { kp: 9.0, ki: 16.0, kd: 0.05, label: "過大Iで発振気味" }
      }
    },
    thermal: {
      name: "電気炉の温度制御（無駄時間付き）",
      desc: "大きな熱容量とヒーター〜センサ間の無駄時間（0.45 s）を持つプロセス制御の代表例",
      equation: "P(s) = e^(−0.45s) / (1.8s + 1)",
      a2: 0.08, a1: 1.8, a0: 1.0, gain: 1.0, delay: 0.45, uMax: 8, tEnd: 16,
      presets: {
        p_only: { kp: 2.2, ki: 0.0, kd: 0.0, label: "Pのみ（目標に届かない）" },
        pi:     { kp: 1.8, ki: 1.1, kd: 0.0, label: "PI制御（標準プロセス）" },
        opt:    { kp: 2.5, ki: 1.45, kd: 0.45, label: "最適PID" },
        zn:     { kp: 3.8, ki: 2.8, kd: 0.55, label: "Z-N調整（やや振動）" },
        osc:    { kp: 5.5, ki: 4.8, kd: 0.0, label: "無駄時間でハンチング" }
      }
    },
    drone: {
      name: "ドローン高度ホバリング制御",
      desc: "重力に抗うほぼ2重積分系の特性。D項（速度ダンピング）なしでは大きく振動する",
      equation: "P(s) = 1 / (0.6s² + 0.18s + 0.05)",
      a2: 0.6, a1: 0.18, a0: 0.05, gain: 1.0, delay: 0.04, uMax: 15, tEnd: 10,
      presets: {
        p_only: { kp: 2.5, ki: 0.0, kd: 0.0, label: "Pのみ（激しい振動）" },
        pi:     { kp: 2.0, ki: 0.8, kd: 0.0, label: "PIのみ（不安定化）" },
        opt:    { kp: 4.5, ki: 1.6, kd: 2.6, label: "安定ホバリングPID" },
        zn:     { kp: 7.0, ki: 3.2, kd: 2.4, label: "高応答アグレッシブ" },
        osc:    { kp: 6.0, ki: 5.0, kd: 0.3, label: "D不足で大きく乱高下" }
      }
    },
    cruise: {
      name: "自動車クルーズコントロール",
      desc: "車体質量と空気抵抗による1次遅れ系。坂道（外乱）でも速度を一定に保てるか検証する",
      equation: "P(s) = 1 / (1.4s + 0.45)",
      a2: 0.05, a1: 1.4, a0: 0.45, gain: 1.0, delay: 0.08, uMax: 10, tEnd: 14,
      presets: {
        p_only: { kp: 2.0, ki: 0.0, kd: 0.0, label: "Pのみ（坂道で減速残存）" },
        pi:     { kp: 2.8, ki: 1.6, kd: 0.0, label: "快適PIクルーズ" },
        opt:    { kp: 3.6, ki: 2.2, kd: 0.35, label: "応答重視PID" },
        zn:     { kp: 5.5, ki: 4.5, kd: 0.4, label: "スポーティ強ゲイン" },
        osc:    { kp: 8.0, ki: 9.0, kd: 0.0, label: "加減速ギクシャク" }
      }
    }
  };

  const LQR_PRESETS = {
    off:      { label: "制御 OFF（自然落下）", mode: "off", qx: 2, qth: 40, r: 0.5 },
    balanced: { label: "LQR 標準最適制御", mode: "lqr", qx: 4, qth: 60, r: 0.4 },
    fast:     { label: "素早い復帰（Q大・R小）", mode: "lqr", qx: 20, qth: 220, r: 0.08 },
    eco:      { label: "省エネ制御（R大）", mode: "lqr", qx: 1, qth: 18, r: 4.0 }
  };

  const QUIZ_QUESTIONS = [
    {
      cat: "基礎・フィードバック",
      q: "フィードバック制御（閉ループ制御）が開ループ制御より本質的に優れている最大の理由はどれか？",
      options: [
        "センサを使わずに安価に構成できるから",
        "出力を測定して偏差を戻すことで、外乱やモデル誤差の影響を自律的に抑えられるから",
        "システムが絶対に不安定にならないことが数学的に保証されるから",
        "制御対象の物理法則を完全に無視して無限の速度で応答できるから"
      ],
      answer: 1,
      explain: "開ループ制御は事前計算した入力を与えるだけなので、向かい風などの外乱やモデル誤差がそのまま出力誤差になる。フィードバック制御は出力を監視して修正し続けるため、不確実性に強い（ロバストな）制御になる（ただし設計を誤ると不安定化するリスクもある）。"
    },
    {
      cat: "ラプラス変換",
      q: "初期値がすべてゼロのとき、時間領域での微分 df(t)/dt はラプラス変換するとどう表されるか？",
      options: [
        "F(s) / s",
        "s · F(s)",
        "e^(−s) · F(s)",
        "F(s) + s"
      ],
      answer: 1,
      explain: "ラプラス変換の微分法則は L{df/dt} = sF(s) − f(0)。初期値ゼロでは単なる「× s」の掛け算になり、微分方程式を代数方程式として解ける。"
    },
    {
      cat: "時間応答",
      q: "標準2次遅れ系において、振動（オーバーシュート）を一切起こさず、かつ最も速く目標値に収束する減衰比 ζ の値はどれか？",
      options: [
        "ζ = 0",
        "ζ = 0.5",
        "ζ = 0.707",
        "ζ = 1.0（臨界減衰）"
      ],
      answer: 3,
      explain: "ζ < 1 は不足減衰（振動・オーバーシュートあり）、ζ > 1 は過減衰（振動しないが応答が遅い）。その境界の ζ = 1.0（臨界減衰）が、オーバーシュートゼロで最速に収束する条件。"
    },
    {
      cat: "時間応答・極配置",
      q: "複素 s平面上で、閉ループ極の実部 σ = −ζωn をより左（負の大きい方向）へ移動させると、時間応答はどう変化するか？",
      options: [
        "収束（整定時間）が速くなる",
        "収束が極端に遅くなる",
        "システムが不安定になり発散する",
        "定常偏差が必ずゼロになる"
      ],
      answer: 0,
      explain: "応答の包絡線は e^(−ζωn t) で減衰し、2%整定時間は Ts ≈ 4 / (ζωn) で近似できる。極が虚軸から左へ離れる（σ が負に大きくなる）ほど速く整定する。"
    },
    {
      cat: "安定判別",
      q: "線形時不変（LTI）システムが漸近安定であるための必要十分条件（極の位置）はどれか？",
      options: [
        "すべての極が右半平面 Re(s) > 0 にある",
        "すべての極が虚軸 Re(s) = 0 上にある",
        "すべての極が複素左半平面 Re(s) < 0 に厳密に存在する",
        "すべての零点が左半平面にあれば極の位置は問わない"
      ],
      answer: 2,
      explain: "1つでも右半平面 Re(s) > 0 に極があると e^(+σt) の発散項が現れる。すべての閉ループ極が厳密に左半平面 Re(s) < 0 にあることが漸近安定の必要十分条件。"
    },
    {
      cat: "安定判別",
      q: "3次特性方程式 s³ + a₂s² + a₁s + a₀ = 0（全係数が正）が安定であるためのラウス・フルビッツの条件はどれか？",
      options: [
        "a₂ + a₁ > a₀",
        "a₂ · a₁ > a₀",
        "a₂ · a₀ > a₁",
        "a₁² > 4 a₂ a₀"
      ],
      answer: 1,
      explain: "3次系のラウス表の第1列は [1, a₂, (a₂a₁ − a₀)/a₂, a₀]。第1列がすべて正になる条件は、全係数 > 0 に加えて a₂a₁ > a₀。"
    },
    {
      cat: "根軌跡",
      q: "根軌跡（Root Locus）とは何を描いた図か？",
      options: [
        "周波数を 0 から ∞ へ変えたときの開ループ周波数応答の軌跡",
        "開ループゲイン K を 0 から ∞ へ変化させたときの、閉ループ極の s平面上での移動軌跡",
        "時間 t を 0 から ∞ へ進めたときのステップ応答の位相面軌道",
        "外乱 d の大きさを変えたときの定常偏差のグラフ"
      ],
      answer: 1,
      explain: "根軌跡は特性方程式 1 + K·G(s)H(s) = 0 の根（閉ループ極）の軌跡。ゲイン K の増加とともに開ループ極から出発し、開ループ零点（または漸近線に沿った無限遠）へ向かう。"
    },
    {
      cat: "周波数応答",
      q: "1次遅れ要素 G(s) = 1 / (Ts + 1) のボード線図において、折点周波数 ω = 1/T より十分高い周波数でのゲイン傾きと位相はどれか？",
      options: [
        "−20 dB/dec、位相 −90°",
        "−40 dB/dec、位相 −180°",
        "+20 dB/dec、位相 +90°",
        "0 dB/dec、位相 −45°"
      ],
      answer: 0,
      explain: "極が1つ増えるごとに高周波のゲイン傾きは −20 dB/dec ずつ急になり、位相は −90° 遅れる。折点周波数 ω = 1/T では −3.01 dB、位相 −45° になる。"
    },
    {
      cat: "周波数応答",
      q: "ナイキスト線図上で、開ループ系が安定なフィードバック系の安定性を判定する際に基準となる「危険点（臨界点）」はどこか？",
      options: [
        "原点 (0, j0)",
        "(+1, j0)",
        "(−1, j0)",
        "(0, −j1)"
      ],
      answer: 2,
      explain: "閉ループ伝達関数の分母は 1 + L(jω) = 0、すなわち L(jω) = −1。ナイキスト軌跡が (−1, j0) を時計回りに包囲すると閉ループ系が不安定になる。この点からの余裕がゲイン余裕・位相余裕。"
    },
    {
      cat: "周波数応答",
      q: "通信遅延や配管遅れなどの「無駄時間 e^(−Ls)」が制御系を不安定にしやすい直接的な理由はどれか？",
      options: [
        "高周波のゲインを無限大に増幅してしまうから",
        "ゲイン（大きさ）は 1 のまま変えずに、周波数に比例して位相だけ −ωL 遅らせ位相余裕を奪うから",
        "定常ゲインをゼロにしてしまうから",
        "システムの次数を1次に下げてしまうから"
      ],
      answer: 1,
      explain: "|e^(−jωL)| = 1 なのでゲイン線図は一切変わりませんが、位相は −ωL [rad] と周波数に比例して際限なく遅れます。その結果、位相余裕が急速に失われハンチング（発振）が起きます。"
    },
    {
      cat: "PID制御",
      q: "PID制御において、ステップ目標値や一定の負荷外乱に対する「定常偏差（オフセット）」を完全にゼロにする働きを持つ項はどれか？",
      options: [
        "比例項（P）",
        "積分項（I）",
        "微分項（D）",
        "ローパスフィルタのみ"
      ],
      answer: 1,
      explain: "積分項 Ki/s は偏差 e(t) が残る限り操作量を蓄積し続けるため、定常状態で偏差が 0 になるまで押し切る（内部モデル原理）。"
    },
    {
      cat: "PID制御",
      q: "実機のPID制御でアクチュエータの出力が上限に張り付いた際、積分項が際限なく溜まって巨大なオーバーシュートを起こす現象を何と呼ぶか？",
      options: [
        "非最小位相逆応答",
        "エイリアシング",
        "積分ワインドアップ（Integrator Windup）",
        "チャタリング"
      ],
      answer: 2,
      explain: "操作量飽和中に積分器が偏差を積分し続ける現象が「ワインドアップ」。飽和時に積分を停止・書き戻しする「アンチワインドアップ（バックカルキュレーション等）」が実機実装では必須。"
    },
    {
      cat: "現代制御",
      q: "状態空間表現 ẋ = Ax + Bu において、状態フィードバック u = −Kx で閉ループ系の極を任意の位置に配置できるための必要十分条件はどれか？",
      options: [
        "システムが開ループ安定であること",
        "(A, B) が可制御（Controllable）であること",
        "行列 A が対角行列であること",
        "入力数と状態数が等しいこと"
      ],
      answer: 1,
      explain: "可制御性行列 Uc = [B, AB, ..., A^(n-1)B] がフルランク（rank Uc = n）、すなわち「可制御」であることが、状態フィードバックによる任意極配置の必要十分条件。"
    },
    {
      cat: "現代制御",
      q: "最適レギュレータ（LQR）の評価関数 J = ∫(xᵀQx + uᵀRu) dt で、重み R を大きくすると制御の振る舞いはどう変わるか？",
      options: [
        "アクチュエータの操作量（エネルギー）を節約し、穏やかでゆっくりした応答になる",
        "操作量を極端に大きくして、超高速・強引に収束させる",
        "システムが必ず不安定になる",
        "状態変数 x の重みとは一切関係なく常に同じゲインになる"
      ],
      answer: 0,
      explain: "R は操作量 u へのペナルティ重み。R を大きくすると「大きな力を出すとコストが高い」と評価され、フィードバックゲイン K が小さくなって省エネで緩やかな制御になる。"
    }
  ];

  const GLOSSARY = [
    { term: "フィードバック制御", en: "Feedback Control", cat: "基礎", desc: "制御量（出力）をセンサで測定して目標値と比較し、偏差をゼロに近づけるよう操作量を連続修正する閉ループ方式" },
    { term: "フィードフォワード制御", en: "Feedforward Control", cat: "基礎", desc: "目標値や測定可能な外乱から、制御対象の逆モデルで先回りして操作量を決める開ループ方式。フィードバックと併用すると高速・高精度" },
    { term: "制御対象（プラント）", en: "Plant  P(s)", cat: "基礎", desc: "制御したい物理システム本体（モータ、炉、航空機、ロボットなど）。微分方程式や伝達関数で数式モデル化する" },
    { term: "偏差", en: "Error  e(t) = r(t) − y(t)", cat: "基礎", desc: "目標値と実際の出力との差。制御器はこの偏差を小さくするよう操作量を計算する" },
    { term: "外乱", en: "Disturbance  d(t)", cat: "基礎", desc: "突風、負荷変動、温度変化など、出力を意図せず乱す外部要因" },
    { term: "感度関数", en: "Sensitivity Function  S(s) = 1/(1+L)", cat: "基礎", desc: "目標値から偏差、および出力外乱から出力への伝達関数。低周波で |S| ≪ 1 にすると外乱抑制・追従性能が高まる" },
    { term: "相補感度関数", en: "Complementary Sensitivity  T(s) = L/(1+L)", cat: "基礎", desc: "目標値から出力、およびセンサノイズから出力への伝達関数。常に S(s) + T(s) = 1 の保存則（水床効果の源）を満たす" },
    { term: "ラプラス変換", en: "Laplace Transform", cat: "モデリング", desc: "時間領域の関数 f(t) を複素周波数領域 F(s) へ写す積分変換。微分方程式を代数方程式に変換する古典制御の共通言語" },
    { term: "伝達関数", en: "Transfer Function  G(s) = Y(s)/U(s)", cat: "モデリング", desc: "初期値ゼロの線形時不変系で、出力と入力のラプラス変換の比で表す入出力特性" },
    { term: "ブロック線図", en: "Block Diagram", cat: "モデリング", desc: "伝達関数ブロック・加え合わせ点・引き出し線で信号の流れとシステム結合を表す図法" },
    { term: "最終値定理", en: "Final Value Theorem", cat: "モデリング", desc: "sF(s) の全極が左半平面にあるとき、lim(t→∞) f(t) = lim(s→0) sF(s) で時間応答を解かずに定常値を求められる定理" },
    { term: "極（ポール）", en: "Pole", cat: "時間応答", desc: "伝達関数の分母を 0 にする複素数 s。固有振動・減衰・安定性を支配する最重要パラメータ" },
    { term: "零点（ゼロ）", en: "Zero", cat: "時間応答", desc: "伝達関数の分子を 0 にする複素数 s。極は変えないが応答の初期挙動やオーバーシュートに影響する。右半平面零点は逆応答を生む" },
    { term: "時定数", en: "Time Constant  T", cat: "時間応答", desc: "1次遅れ系でステップ応答が最終値の 63.2%（1 − e⁻¹）に達する時間。応答の速さの指標" },
    { term: "減衰比", en: "Damping Ratio  ζ", cat: "時間応答", desc: "2次遅れ系の振動の収まりやすさを示す無次元数。0 < ζ < 1 で不足減衰、ζ = 1 で臨界減衰、ζ > 1 で過減衰" },
    { term: "固有角周波数", en: "Natural Frequency  ωn", cat: "時間応答", desc: "減衰がない（ζ = 0）ときの自然振動の角周波数 [rad/s]。大きいほど応答が速い" },
    { term: "オーバーシュート", en: "Overshoot  Mp", cat: "時間応答", desc: "ステップ応答が最終目標値を一時的に超える最大超過量（%）。2次系では ζ のみで決まる" },
    { term: "整定時間", en: "Settling Time  Ts", cat: "時間応答", desc: "ステップ応答が目標値の許容帯（±2% または ±5%）内に入って二度と出なくなるまでの時間。Ts ≈ 4/(ζωn)" },
    { term: "非最小位相系", en: "Non-Minimum Phase System", cat: "時間応答", desc: "右半平面に零点や無駄時間を持つ系。ステップ入力直後に目標と逆方向へ一旦動く「逆応答」が生じ、制御が難しい" },
    { term: "BIBO安定性", en: "Bounded-Input Bounded-Output Stability", cat: "安定判別", desc: "あらゆる有界入力に対して出力も有界に留まる性質。LTI系では全極が左半平面にあることと同値" },
    { term: "ラウス・フルビッツの安定判別法", en: "Routh-Hurwitz Criterion", cat: "安定判別", desc: "高次特性方程式の根を解かず、係数から作るラウス表第1列の符号変化回数で右半平面極の個数を判定する代数的手法" },
    { term: "根軌跡法", en: "Root Locus Method", cat: "安定判別", desc: "ループゲイン K を 0 から ∞ に変えたときの閉ループ極の軌跡を s平面に描き、安定限界や極移動を把握する手法" },
    { term: "定常偏差", en: "Steady-State Error  e_ss", cat: "安定判別", desc: "十分に時間が経過したあとに残る目標値と出力のズレ。開ループの積分器の数（システムの「型」）で決まる" },
    { term: "周波数応答", en: "Frequency Response  G(jω)", cat: "周波数応答", desc: "正弦波入力 sin(ωt) に対する定常出力の振幅比 |G(jω)| と位相差 ∠G(jω) の周波数特性" },
    { term: "ボード線図", en: "Bode Plot", cat: "周波数応答", desc: "横軸を対数周波数 ω とし、ゲイン [dB] と位相 [deg] を上下2段に描く周波数応答図。直列要素が足し算になるのが強み" },
    { term: "ナイキスト線図", en: "Nyquist Plot", cat: "周波数応答", desc: "複素平面上に G(jω) の軌跡を描いたベクトル軌跡。危険点 (−1, j0) の包囲数から閉ループ安定性を厳密に判定できる" },
    { term: "ゲイン余裕", en: "Gain Margin  gm [dB]", cat: "周波数応答", desc: "位相が −180° になる周波数で、ゲインをあと何 dB 上げると不安定になるかを示す安全余裕。一般に 6〜12 dB 以上が目安" },
    { term: "位相余裕", en: "Phase Margin  φm [deg]", cat: "周波数応答", desc: "ゲインが 0 dB になる周波数で、位相が −180° まであと何度あるかを示す指標。一般に 40°〜60° が良好な減衰の目安" },
    { term: "無駄時間", en: "Dead Time / Time Delay  e^(−Ls)", cat: "周波数応答", desc: "入力を加えてから出力に変化が現れるまでの純粋な時間遅れ。位相余裕を急激に奪う制御工学の宿敵" },
    { term: "位相進み補償", en: "Phase-Lead Compensator", cat: "周波数応答", desc: "ゲイン交差周波数付近で位相を進め、位相余裕を増やして応答の速さと安定性を同時に改善する補償器" },
    { term: "PID制御", en: "Proportional-Integral-Derivative Control", cat: "PID制御", desc: "現在（P）・過去の蓄積（I）・未来の傾き（D）の3要素で操作量を決める、産業界の9割以上を支える万能制御則" },
    { term: "ジーグラー・ニコルス法", en: "Ziegler-Nichols Tuning", cat: "PID制御", desc: "Pゲインを上げて持続振動する限界ゲイン Ku と周期 Tu から PID定数を決める古典的な実験チューニング則" },
    { term: "積分ワインドアップ", en: "Integrator Windup", cat: "PID制御", desc: "アクチュエータの飽和中も積分項が過剰に蓄積し、復帰時に大きなオーバーシュートを起こす実機トラブル" },
    { term: "アンチワインドアップ", en: "Anti-Windup", cat: "PID制御", desc: "操作量が上下限に飽和した際に積分値の過剰蓄積を抑制・クランプする保護機構" },
    { term: "状態空間表現", en: "State-Space Representation", cat: "現代制御", desc: "システムの内部状態ベクトル x(t) を用い、1階連立微分方程式 ẋ = Ax + Bu, y = Cx + Du で記述する現代制御の枠組み。多入出力（MIMO）に対応" },
    { term: "可制御性", en: "Controllability", cat: "現代制御", desc: "適切な入力 u(t) で、システムを任意の初期状態から任意の目標状態へ有限時間で移せるかという構造的性質" },
    { term: "可観測性", en: "Observability", cat: "現代制御", desc: "出力 y(t) と入力 u(t) の観測履歴から、直接測れない内部状態 x(t) を一意に推定できるかという性質" },
    { term: "極配置法", en: "Pole Placement", cat: "現代制御", desc: "状態フィードバック u = −Kx のゲイン行列 K を設計し、閉ループ系の極を望みの位置へ配置する手法" },
    { term: "最適レギュレータ（LQR）", en: "Linear Quadratic Regulator", cat: "現代制御", desc: "状態誤差 xᵀQx と操作エネルギー uᵀRu の二次評価関数を最小化する最適ゲイン K を、リッカチ方程式から求める理論" },
    { term: "状態オブザーバ", en: "Luenberger Observer", cat: "現代制御", desc: "速度や角度など直接測れない内部状態を、プラントモデルと出力誤差のフィードバックからリアルタイムに推定する計算機" },
    { term: "カルマンフィルタ", en: "Kalman Filter", cat: "現代制御", desc: "プロセス雑音と観測ノイズがある環境で、最小分散（最適）の状態推定を行う確率的オブザーバ。アポロ計画から自動運転まで使われる" },
    { term: "モデル予測制御（MPC）", en: "Model Predictive Control", cat: "現代制御", desc: "毎ステップ有限未来をモデルで予測し、操作量・状態の制約を満たす最適入力をオンライン最適化し続ける制御手法" }
  ];

  const SEARCH_CHAPTERS = [
    { id: "overview", title: "第1章：制御工学の全体像とフィードバック", desc: "開ループ vs 閉ループ、ブロック線図、外乱抑制と感度関数", tag: "CHAPTER 01" },
    { id: "modeling", title: "第2章：モデリング・ラプラス変換・伝達関数", desc: "ばね-マス-ダンパ物理モデル、微分方程式の代数化、ラプラス変換表", tag: "CHAPTER 02" },
    { id: "time-response", title: "第3章：時間応答と s平面の極配置", desc: "1次・2次遅れ系、減衰比 ζ、オーバーシュート、ドラッグ可能な極と逆応答", tag: "CHAPTER 03" },
    { id: "stability", title: "第4章：安定判別（ラウス表）と根軌跡法", desc: "ラウス・フルビッツ安定判別計算機、ゲイン変化による極移動シミュレーター", tag: "CHAPTER 04" },
    { id: "frequency", title: "第5章：周波数応答・ボード線図・ナイキスト線図", desc: "ゲイン余裕・位相余裕、無駄時間の影響、位相進み補償ラボ", tag: "CHAPTER 05" },
    { id: "pid", title: "第6章：PID制御の実践チューニング実験室", desc: "P/I/D分解波形、外乱投入、操作量飽和＆アンチワインドアップ、4種のプラント", tag: "CHAPTER 06" },
    { id: "modern", title: "第7章：現代制御理論と倒立振子 LQR シミュレーター", desc: "状態空間表現、可制御・可観測性、リッカチ方程式、リアルタイムLQR倒立振子", tag: "CHAPTER 07" },
    { id: "quiz-glossary", title: "理解度クイズ ＆ 制御工学用語辞書", desc: "全14問の4択演習クイズと42語の検索可能リファレンス", tag: "QUIZ & GLOSSARY" },
    { id: "visitor-counter", title: "来客数カウンター（累計・個人訪問記録）", desc: "全訪問者リアルタイム集計カウンターとブラウザ別訪問回数", tag: "COUNTER" }
  ];

  window.CTRL_ATLAS_DATA = {
    BLOCK_ELEMENTS,
    LAPLACE_PAIRS,
    SECOND_ORDER_PRESETS,
    ROUTH_PRESETS,
    ROOT_LOCUS_PLANTS,
    FREQ_PRESETS,
    PID_PLANTS,
    LQR_PRESETS,
    QUIZ_QUESTIONS,
    GLOSSARY,
    SEARCH_CHAPTERS
  };
})();
