(function(){
'use strict';

/* ============================================================
   SacroMont ECG Lab
   12-lead teaching simulator + reading guide + cardiac atlas
   Educational simulation only. Not for clinical diagnosis.
   ============================================================ */

const D2R = Math.PI / 180;
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round = (v, n = 0) => Number(v.toFixed(n));

const LEAD_ORDER = ["I","II","III","aVR","aVL","aVF","V1","V2","V3","V4","V5","V6"];

const LEAD_INFO = {
  I:   { name:"I",   territory:"高侧壁", view:"左臂 − 右臂", place:"左上肢 / 右上肢", qrs:"qR / R" },
  II:  { name:"II",  territory:"下壁",   view:"左腿 − 右臂", place:"左下肢 / 右上肢", qrs:"qR / R" },
  III: { name:"III", territory:"下壁",   view:"左腿 − 左臂", place:"左下肢 / 左上肢", qrs:"qR / R" },
  aVR: { name:"aVR", territory:"右肩 / 心腔", view:"加压右臂", place:"右上肢", qrs:"rS / QS" },
  aVL: { name:"aVL", territory:"高侧壁", view:"加压左臂", place:"左上肢", qrs:"qR / R" },
  aVF: { name:"aVF", territory:"下壁",   view:"加压左腿", place:"左下肢", qrs:"qR / R" },
  V1:  { name:"V1",  territory:"右室 / 室间隔", view:"横面右胸骨旁", place:"胸骨右缘第 4 肋间", qrs:"rS" },
  V2:  { name:"V2",  territory:"室间隔 / 前壁", view:"横面左胸骨旁", place:"胸骨左缘第 4 肋间", qrs:"rS / RS" },
  V3:  { name:"V3",  territory:"前壁", view:"横面前壁", place:"V2–V4 连线中点", qrs:"RS" },
  V4:  { name:"V4",  territory:"前壁 / 心尖", view:"横面心尖", place:"左锁骨中线第 5 肋间", qrs:"Rs" },
  V5:  { name:"V5",  territory:"侧壁", view:"横面侧壁", place:"左腋前线第 5 肋间", qrs:"qRs" },
  V6:  { name:"V6",  territory:"侧壁", view:"横面侧壁", place:"左腋中线第 5 肋间", qrs:"qRs" }
};

const GROUPS = [
  { id:"normal",    label:"正常",             color:"#66e3a5" },
  { id:"rhythm",    label:"节律与心律失常",   color:"#ffc857" },
  { id:"conduction",label:"传导异常",         color:"#a999ff" },
  { id:"ischemia",  label:"心肌缺血与梗死",   color:"#ff6b8a" },
  { id:"cardio",    label:"心肌病与肥厚",     color:"#5ee7ff" },
  { id:"other",     label:"其他",             color:"#f3a44b" }
];
const GROUP_BY_ID = Object.fromEntries(GROUPS.map(g => [g.id, g]));

/* Normal 12-lead vector template. Amplitudes are in mV, durations in ms. */
const BASE = {
  I:   { p: .10, q: .01, r: .55, s: .08, t: .20 },
  II:  { p: .14, q: .02, r: .95, s: .10, t: .27 },
  III: { p: .05, q: .01, r: .38, s: .06, t: .09 },
  aVR: { p: -.11, q: .00, r: .12, s: .85, t: -.21 },
  aVL: { p: .04, q: .00, r: .18, s: .10, t: .05 },
  aVF: { p: .10, q: .02, r: .75, s: .08, t: .17 },
  V1:  { p: .05, q: .00, r: .20, s: 1.15, t: -.08 },
  V2:  { p: .07, q: .00, r: .35, s: 1.30, t: .26 },
  V3:  { p: .08, q: .01, r: .75, s: .85, t: .32 },
  V4:  { p: .09, q: .01, r: 1.15, s: .40, t: .32 },
  V5:  { p: .08, q: .03, r: 1.25, s: .18, t: .28 },
  V6:  { p: .07, q: .03, r: .95, s: .08, t: .22 }
};
const U_BASE = { I:.010, II:.018, III:.008, aVR:-.012, aVL:.006, aVF:.014, V1:0, V2:.030, V3:.036, V4:.026, V5:.016, V6:.010 };
const FLUTTER_AMP = { I:.045, II:.11, III:.10, aVR:-.065, aVL:.025, aVF:.10, V1:.10, V2:.045, V3:.025, V4:.015, V5:.010, V6:.008 };
const FIB_AMP = { I:.034, II:.045, III:.036, aVR:.028, aVL:.028, aVF:.040, V1:.072, V2:.050, V3:.038, V4:.030, V5:.024, V6:.020 };

/* ============================================================
   CLINICAL EXAMPLES
   ============================================================ */

const CONDITIONS = [
  {
    id:"normal", group:"normal", name:"正常窦性心律", hr:72, rhythm:"窦性心律",
    pr:160, qrs:92, qt:400, pMode:"sinus", qrsMorph:"normal", previewLead:"II",
    findings:[
      "节律规则，每个 P 波后都跟随一个 QRS，PR 间期固定。",
      "P 波在 I、II、aVF、V4–V6 直立，aVR 倒置。",
      "心率约 72 次/分，位于 60–100 的正常范围。",
      "QRS 窄；胸导联 R 波从 V1 到 V4/V5 逐渐增高。",
      "ST 段等电位，T 波方向与 QRS 主波一致。"
    ],
    mechanism:"窦房结按 60–100 次/分发放冲动，经心房、房室结、希氏束–浦肯野系统依次传到心室。P、QRS、T 分别对应心房除极、心室除极和心室复极。",
    note:"这是整个页面的基线。其他病例都在此基础上改变节律、传导或复极。"
  },
  {
    id:"sinus-brady", group:"rhythm", name:"窦性心动过缓", hr:45, rhythm:"窦性心律，心动过缓",
    pr:160, qrs:92, qt:460, pMode:"sinus", qrsMorph:"normal", previewLead:"II",
    findings:[
      "P 波形态与窦性心律一致，每个 P 波都下传 QRS。",
      "心率约 45 次/分，低于 60 次/分。",
      "PR、QRS 通常正常；QT 可随慢心率而延长。",
      "常见于运动员、睡眠、药物、甲状腺功能减退、窦房结功能障碍或下壁心肌缺血。"
    ],
    mechanism:"窦房结自律性降低或迷走神经张力增强，导致心房除极频率减慢。若心动过缓伴晕厥、低血压或运动耐量下降，需要临床评估。",
    note:"“慢”本身不等于病理；关键是是否与症状、血压和其他心律异常相关。"
  },
  {
    id:"sinus-tachy", group:"rhythm", name:"窦性心动过速", hr:120, rhythm:"窦性心律，心动过速",
    pr:150, qrs:90, qt:320, pMode:"sinus", qrsMorph:"normal", previewLead:"II",
    findings:[
      "窦性 P 波仍然存在，P-QRS 关系固定。",
      "心率约 120 次/分，高于 100 次/分。",
      "心率增快时 P 波可能落在前一个 T 波上，PR 略显缩短。",
      "常见于发热、贫血、缺氧、疼痛、焦虑、甲状腺功能亢进、心力衰竭或容量不足。"
    ],
    mechanism:"窦房结受交感神经兴奋或迷走张力下降驱动，发放频率增加。房室结不应期缩短，但仍保持 1:1 传导。",
    note:"窦性心动过速通常是“继发”的：先找原因，而不是只把心率压下来。"
  },
  {
    id:"afib", group:"rhythm", name:"心房颤动", hr:90, rhythm:"心房颤动，RR 绝对不齐", hrLabel:"平均心室率",
    pr:null, prText:"—", qrs:92, qt:360, pMode:"none", beatPattern:"afib", previewLead:"V1",
    rrPattern:[.62,.76,.52,.84,.48,.70,.58,.82,.50,.72,.60,.86],
    findings:[
      "P 波消失，代之以大小、形态、间距不规则的 f 波（V1 常最明显）。",
      "RR 间期绝对不规则。",
      "QRS 通常窄；若出现宽 QRS，要考虑束支阻滞、差传或室性节律。",
      "心室率可快可慢，本例平均约 90 次/分。"
    ],
    mechanism:"心房内存在多个游走性折返或异位兴奋灶，心房不再同步收缩；房室结受到不规则轰击，因此心室律绝对不齐。心房有效收缩丧失，同时存在血栓栓塞风险。",
    note:"房颤是常见心律失常；卒中风险评估与抗凝决策属于临床范畴，不是仅靠心电图决定。"
  },
  {
    id:"flutter", group:"rhythm", name:"心房扑动（2:1 传导）", hr:150, rhythm:"心房扑动，2:1 传导", hrLabel:"心室率",
    pr:null, prText:"—", qrs:92, qt:280, pMode:"flutter", previewLead:"II", atrialRate:300,
    findings:[
      "P 波消失，出现连续、规则的锯齿状 F 波；II、III、aVF 常明显。",
      "心房率约 300 次/分；2:1 传导时心室率约 150 次/分。",
      "F 波在 II/III/aVF 常为负向，V1 可正向。",
      "房室传导比例可以是 2:1、3:1、4:1 或可变。"
    ],
    mechanism:"典型房扑多由右心房三尖瓣环附近的折返环路驱动，激动在心房内环行，形成每 0.2 秒一次的 F 波。房室结以固定或不固定比例下传。",
    note:"急性的 2:1 房扑在 150 次/分时应警惕；别把锯齿状基线误认为普通 P 波。"
  },
  {
    id:"svt", group:"rhythm", name:"阵发性室上性心动过速", hr:180, rhythm:"窄 QRS 规则心动过速",
    pr:null, prText:"—（P 隐藏）", qrs:92, qt:250, pMode:"none", previewLead:"II",
    findings:[
      "规则、窄 QRS 心动过速，心率约 180 次/分。",
      "P 波多不可见，或逆行埋藏在 QRS/T 中。",
      "突发突止是典型病史；心电图需与窦性心动过速、房速、房扑 2:1 鉴别。",
      "血流动力学是否稳定比“具体是哪一种室上速”更先决定处理紧急程度。"
    ],
    mechanism:"最常见的机制是房室结折返（AVNRT）或房室折返（AVRT）。冲动在房室结或旁路与心房之间快速循环，心室通过正常希浦系统除极，所以 QRS 窄。",
    note:"本页的 P 波被隐藏；现实中可用迷走刺激或药物尝试终止，但必须由临床人员判断。"
  },
  {
    id:"vt", group:"rhythm", name:"室性心动过速", hr:160, rhythm:"宽 QRS 规则心动过速",
    pr:null, prText:"—", qrs:160, qt:420, qtText:"—", pMode:"none", qrsMorph:"vt", previewLead:"V1", urgent:true,
    t:{V1:.18,V2:.22,V5:-.18,V6:-.16},
    findings:[
      "宽 QRS 规则心动过速，心率约 160 次/分。",
      "QRS ≥ 120 ms；常见房室分离、融合波、捕获波。",
      "P 波多不可辨认；必须与伴差传的室上性心动过速鉴别。",
      "持续室速可导致低血压、晕厥甚至心脏骤停，是危急心电图。"
    ],
    mechanism:"心室肌内存在折返环路或异位兴奋灶，心室独立快速除极。由于冲动不经正常希浦系统同步传导，QRS 变宽，并常伴有房室分离。",
    note:"宽 QRS 心动过速在不能确定时，临床通常先按室速处理；需要立即急救评估。"
  },
  {
    id:"pvc-bigeminy", group:"rhythm", name:"室性早搏（二联律）", hr:75, rhythm:"窦性心律 + 室性早搏二联律",
    pr:160, prText:"160（窦性）", qrs:160, normalQrs:92, qrsText:"160（早搏）", qt:400, qtText:"400（窦性）",
    pMode:"sinus", beatPattern:"pvc-bigeminy", previewLead:"II",
    findings:[
      "正常窦性搏动与提前出现的宽大畸形 QRS 交替。",
      "早搏前无相关 P 波；早搏 QRS 宽，T 波方向与主波相反。",
      "早搏后常有完全代偿间歇。",
      "二联律指每两个心搏中有一个早搏；频发、多源、成对或 R-on-T 需进一步评估。"
    ],
    mechanism:"心室异位兴奋灶提前发放冲动，经心室肌缓慢传导，形成宽大畸形 QRS；随后常出现代偿间歇，使下一次窦性搏动按时恢复。",
    note:"偶发室早可见于健康人；症状、频率、形态和基础心脏病决定其临床意义。"
  },
  {
    id:"avb1", group:"conduction", name:"一度房室传导阻滞", hr:62, rhythm:"窦性心律，PR 延长",
    pr:280, qrs:92, qt:410, pMode:"sinus", previewLead:"II",
    findings:[
      "PR 间期 > 200 ms（示例约 280 ms），每个 P 波均能下传 QRS。",
      "PR 固定延长，无脱落。",
      "QRS 通常窄；P 波形态与频率可正常。",
      "可见于迷走张力增高、药物、心肌炎、传导系统退行性变或下壁心肌缺血。"
    ],
    mechanism:"房室结或希氏束传导延迟，使心房到心室的传导时间延长，但每次冲动仍能通过。若出现脱落就升级为二度或高度房室阻滞。",
    note:"孤立的一度房室阻滞往往相对良性；若合并晕厥、交替性束支阻滞或 PR 明显延长，需要进一步检查。"
  },
  {
    id:"avb3", group:"conduction", name:"三度房室传导阻滞", hr:40, rhythm:"心房与心室分离", hrLabel:"心室率",
    pr:null, prText:"分离", qrs:130, qt:500, pMode:"independent", pRate:80, previewLead:"II", urgent:true,
    findings:[
      "P 波与 QRS 波完全无关，PR 间期不固定。",
      "心房率高于心室率（本例 P 约 80 次/分，心室约 40 次/分）。",
      "心室律缓慢而规则；QRS 可宽（室性逸搏）或窄（交界区逸搏）。",
      "可导致晕厥、心力衰竭、猝死，是危急心电图。"
    ],
    mechanism:"房室传导完全中断，心房冲动不能到达心室。心室由下方的逸搏灶控制，频率慢；心房与心室各自按自己的节奏跳动，形成房室分离。",
    note:"见完全性房室阻滞伴症状、低血压或宽 QRS 逸搏时，需要紧急起搏评估。"
  },
  {
    id:"rbbb", group:"conduction", name:"完全性右束支传导阻滞", hr:72, rhythm:"窦性心律",
    pr:160, qrs:140, qt:405, pMode:"sinus", qrsMorph:"rbbb", previewLead:"V1",
    t:{V1:-.12,V2:-.18,V3:-.05},
    findings:[
      "QRS ≥ 120 ms；V1/V2 呈 rsR' 型（“兔耳”）。",
      "I、aVL、V5、V6 可见宽而钝的 S 波。",
      "V1–V2 常伴继发性 T 波倒置。",
      "可见于右心负荷、肺栓塞、先天性心脏病、传导系统退变，也可见于正常人。"
    ],
    mechanism:"右束支传导中断，右心室不能与左心室同步除极，而是在左心室除极后通过心肌缓慢除极。因此 QRS 后半部在右胸导联形成 R'，在左胸导联形成宽 S。",
    note:"RBBB 的 QRS 形态可掩盖或模拟某些右心室病变，需要结合临床和超声。"
  },
  {
    id:"lbbb", group:"conduction", name:"完全性左束支传导阻滞", hr:72, rhythm:"窦性心律",
    pr:160, qrs:150, qt:410, pMode:"sinus", qrsMorph:"lbbb", previewLead:"V6",
    r:{I:1.0,aVL:.88,aVF:.25,V5:1.4,V6:1.2},
    s:{III:.85,aVF:.85,V1:1.55,V2:1.6,V3:1.2},
    t:{V1:.28,V2:.35,V3:.22,I:-.18,aVL:-.18,V5:-.22,V6:-.18},
    st:{V1:.08,V2:.10,V3:.06,I:-.05,aVL:-.06,V5:-.07,V6:-.07},
    findings:[
      "QRS ≥ 120 ms；V1/V2 呈 QS 或 rS。",
      "I、aVL、V5、V6 呈宽大、切迹的 R 波；无间隔 q 波。",
      "ST-T 方向与 QRS 主波相反（继发性改变）。",
      "左束支阻滞可掩盖心肌梗死；新发左束支阻滞合并胸痛需要警惕。"
    ],
    mechanism:"左束支传导中断，左心室不能按正常方向快速除极，室间隔先由右向左除极，随后左心室经心肌缓慢除极。这使侧壁导联出现宽 R，右胸导联出现深 QS/rS，并产生继发性 ST-T 改变。",
    note:"LBBB 不能仅凭 ST 段抬高诊断心肌梗死；需要结合临床、Sgarbossa 标准和肌钙蛋白等。"
  },
  {
    id:"wpw", group:"conduction", name:"预激综合征（WPW）", hr:70, rhythm:"窦性心律，预激波群",
    pr:100, qrs:125, qt:400, pMode:"sinus", qrsMorph:"wpw", previewLead:"I",
    findings:[
      "PR < 120 ms；QRS 起始部可见 δ 波（顿挫）。",
      "QRS 增宽，约 120–130 ms，伴继发性 ST-T 改变。",
      "房室之间存在附加旁路，心室可被提前激动。",
      "可发生房室折返性心动过速；房颤经旁路下传时可出现极快心室率。"
    ],
    mechanism:"存在一条绕过房室结的旁路（Kent 束），窦房结冲动经旁路提前到达心室，使 PR 缩短，QRS 起始部出现缓慢上升的 δ 波；心室随后经正常传导系统除极。",
    note:"预激合并房颤时，禁用单纯阻滞房室结的药物可能诱发极快心室率；具体用药由临床决定。"
  },
  {
    id:"stemi-inferior", group:"ischemia", name:"急性下壁 STEMI", hr:78, rhythm:"窦性心律",
    pr:160, qrs:92, qt:390, pMode:"sinus", previewLead:"II", urgent:true,
    st:{II:.30,III:.34,aVF:.30,I:-.14,aVL:-.16},
    q:{II:.05,III:.08,aVF:.06},
    findings:[
      "II、III、aVF 的 ST 段抬高，I、aVL 可见对应性压低。",
      "ST 段可呈弓背向上或与 T 波融合成单相曲线，病理性 Q 波可逐渐形成。",
      "常伴窦性心动过缓、房室阻滞或低血压，但并非必然。",
      "这是急性冠脉闭塞的危急心电图，需要立即急诊再灌注评估。"
    ],
    mechanism:"右冠状动脉或左回旋支闭塞导致下壁透壁性心肌损伤，损伤电流在面向下壁的导联产生 ST 段抬高。I、aVL 面向相反方向，因此出现对应性 ST 段压低。",
    note:"ST 抬高并不等于一定心肌梗死，但下壁导联的 ST 抬高伴对应性压低必须按急症处理。"
  },
  {
    id:"stemi-anterior", group:"ischemia", name:"急性前壁 STEMI", hr:92, rhythm:"窦性心律",
    pr:160, qrs:95, qt:360, pMode:"sinus", previewLead:"V2", urgent:true,
    st:{V1:.15,V2:.40,V3:.45,V4:.32,V5:.12,V6:.05,II:-.07,III:-.07,aVF:-.07},
    t:{V2:.40,V3:.45,V4:.40,V5:.34},
    findings:[
      "V1–V4（常 V2–V4）的 ST 段抬高，T 波高尖或与 ST 段融合。",
      "下壁导联可出现对应性 ST 段压低。",
      "前壁导联 R 波可减低，随后形成 Q 波。",
      "多由左前降支（LAD）闭塞引起，需要立即急救。"
    ],
    mechanism:"LAD 闭塞造成前壁、室间隔和心尖部透壁性缺血损伤，面向这些区域的 V1–V4 出现 ST 段抬高；下壁导联可能记录到镜像性压低。",
    note:"前壁 STEMI 可出现心源性休克或室性心律失常，需尽快完成再灌注评估。"
  },
  {
    id:"stemi-lateral", group:"ischemia", name:"急性侧壁 STEMI", hr:95, rhythm:"窦性心律",
    pr:160, qrs:95, qt:350, pMode:"sinus", previewLead:"V5", urgent:true,
    st:{I:.22,aVL:.28,V5:.30,V6:.26,III:-.14,aVF:-.12},
    t:{I:.28,aVL:.26,V5:.32,V6:.30},
    findings:[
      "I、aVL、V5、V6 的 ST 段抬高。",
      "III、aVF 可出现对应性 ST 段压低。",
      "高侧壁（I、aVL）与侧壁（V5、V6）常同时受累。",
      "常见于左回旋支或对角支闭塞，需要紧急评估。"
    ],
    mechanism:"侧壁心肌缺血/损伤产生面向 I、aVL、V5、V6 的损伤电流，使这些导联 ST 段抬高；下壁导联可能呈镜像改变。",
    note:"I、aVL 的 ST 抬高有时较细微，需结合下壁对应性压低和高侧壁导联仔细判断。"
  },
  {
    id:"ischemia", group:"ischemia", name:"心肌缺血 / NSTEMI 示例", hr:85, rhythm:"窦性心律",
    pr:160, qrs:92, qt:360, pMode:"sinus", previewLead:"V5",
    st:{I:-.10,aVL:-.10,II:-.04,aVF:-.03,V4:-.14,V5:-.18,V6:-.14},
    t:{I:-.16,aVL:-.16,V4:-.22,V5:-.26,V6:-.20},
    findings:[
      "水平型或下斜型 ST 段压低，伴 T 波倒置或双向。",
      "没有持续性 ST 段抬高；缺血改变可随症状动态变化。",
      "仅凭心电图不能可靠区分 NSTEMI 与不稳定型心绞痛，需要肌钙蛋白和临床背景。",
      "ST 段压低也可见于低钾、洋地黄效应、左室肥厚劳损等，需鉴别。"
    ],
    mechanism:"心内膜下心肌缺血时，损伤电流方向与透壁性梗死相反，面向缺血区的导联出现 ST 段压低和 T 波倒置。它可能代表可逆性缺血，也可能是急性冠脉综合征的一部分。",
    note:"“ST 段压低”不是单一疾病；要结合症状、动态心电图和心肌损伤标志物。"
  },
  {
    id:"old-inferior-mi", group:"ischemia", name:"陈旧性下壁心肌梗死", hr:72, rhythm:"窦性心律",
    pr:160, qrs:95, qt:410, pMode:"sinus", previewLead:"III",
    q:{II:.20,III:.35,aVF:.30},
    r:{II:.55,III:.15,aVF:.25},
    t:{II:-.14,III:-.18,aVF:-.16},
    findings:[
      "II、III、aVF 出现病理性 Q 波（宽/深），R 波减小或消失。",
      "可伴 T 波倒置；ST 段通常已回到等电位。",
      "Q 波提示透壁性心肌瘢痕，但 Q 波并不总是等同于“确定既往心梗”。",
      "需与肺栓塞、WPW、肥厚型心肌病等引起的假性 Q 波鉴别。"
    ],
    mechanism:"既往透壁性心肌梗死愈合后形成纤维瘢痕，该区域不再产生除极向量。覆盖它的导联从“面向除极”变成“面对瘢痕”，因此记录到初始负向 Q 波。",
    note:"病理性 Q 波可以是陈旧梗死，也可见于非梗死原因；结合病史、影像和既往心电图。"
  },
  {
    id:"lvh", group:"cardio", name:"左心室肥厚", hr:75, rhythm:"窦性心律",
    pr:160, qrs:105, qt:400, pMode:"sinus", previewLead:"V6",
    r:{I:1.05,aVL:.95,aVF:.25,V4:1.75,V5:1.85,V6:1.45},
    s:{III:.85,aVF:.90,V1:1.70,V2:1.75,V3:1.45},
    t:{I:-.22,aVL:-.22,V4:-.18,V5:-.25,V6:-.20},
    st:{I:-.06,aVL:-.08,V4:-.06,V5:-.09,V6:-.08},
    findings:[
      "左室高电压：S(V1) + R(V5/V6) ≥ 3.5 mV（Sokolow–Lyon 标准）。",
      "侧壁（I、aVL、V5、V6）ST 段压低、T 波倒置，可呈劳损型改变。",
      "常见左电轴和左房扩大；QRS 可轻度增宽。",
      "常见于高血压、主动脉瓣病变、肥厚型心肌病；电压标准敏感度和特异度都有限。"
    ],
    mechanism:"左心室心肌质量增加，使除极向量增大，尤其在面向左室侧壁的导联上出现高 R。除极顺序改变和心内膜下复极异常可产生 ST-T 劳损改变。",
    note:"LVH 的心电图标准不是确诊试验；超声心动图能直接评估室壁厚度和腔室大小。"
  },
  {
    id:"rvh", group:"cardio", name:"右心室肥厚", hr:75, rhythm:"窦性心律",
    pr:160, qrs:100, qt:400, pMode:"sinus", previewLead:"V1",
    r:{I:.25,aVL:.05,III:.65,aVF:.95,V1:1.35,V2:1.0},
    s:{I:.45,aVL:.35,aVF:.10,V1:.30,V2:.60,V5:1.10,V6:1.00},
    t:{V1:-.18,V2:-.22,V3:-.06},
    findings:[
      "右电轴偏转（> +90°），V1 的 R 波增高、R/S > 1。",
      "V5–V6 出现深 S 波；右胸导联 T 波倒置。",
      "可伴右房扩大（II 导联高尖 P）。",
      "常见于肺动脉高压、肺心病、右室流出道梗阻、先天性心脏病等。"
    ],
    mechanism:"右心室压力或容量负荷增加导致右室质量增大，综合除极向量向右、向前偏移。右胸导联因此看到更高的 R，左胸导联看到更深的 S。",
    note:"右室肥厚的心电图线索常与肺栓塞、慢性肺病相关；需要超声或血流动力学评估。"
  },
  {
    id:"hcm", group:"cardio", name:"肥厚型心肌病", hr:75, rhythm:"窦性心律",
    pr:150, qrs:100, qt:400, pMode:"sinus", previewLead:"V6",
    q:{II:.18,III:.22,aVF:.18,V4:.20,V5:.28,V6:.22},
    r:{I:1.0,aVL:.85,aVF:.25,V4:1.6,V5:1.75,V6:1.4},
    s:{III:.85,aVF:.85,V1:1.6,V2:1.6,V3:1.3},
    t:{I:-.22,aVL:-.22,V4:-.24,V5:-.28,V6:-.22},
    st:{I:-.05,aVL:-.06,V4:-.05,V5:-.08,V6:-.06},
    findings:[
      "左室高电压，常伴左电轴。",
      "深而窄的间隔性 Q 波，常见于 II、III、aVF、V4–V6。",
      "侧壁 T 波倒置和 ST 改变。",
      "可合并左房扩大、心律失常；确诊靠超声心动图或心脏磁共振。"
    ],
    mechanism:"心肌肌节蛋白突变导致心肌不对称肥厚，室间隔和左室壁增厚。除极向量增大且初始室间隔除极异常，形成高电压与深 Q 波；复极顺序异常出现 T 波倒置。",
    note:"HCM 的心电图可以与 LVH 或急性缺血相似，也会出现假性 Q 波；影像学是关键。"
  },
  {
    id:"dcm", group:"cardio", name:"扩张型心肌病", hr:100, rhythm:"窦性心动过速 + 完全性左束支阻滞",
    pr:200, qrs:150, qt:360, pMode:"sinus", qrsMorph:"lbbb", previewLead:"V6",
    r:{I:1.0,aVL:.8,aVF:.3,V5:1.25,V6:1.1},
    s:{III:.85,aVF:.85,V1:1.45,V2:1.5,V3:1.15},
    t:{V1:.26,V2:.32,V3:.20,I:-.16,aVL:-.16,V5:-.20,V6:-.16},
    st:{V1:.07,V2:.09,V3:.05,I:-.04,aVL:-.05,V5:-.06,V6:-.06},
    findings:[
      "常见窦性心动过速、完全性左束支传导阻滞、左室高电压或非特异性 ST-T 改变。",
      "可伴一度房室阻滞、房颤或室性心律失常。",
      "心电图本身不特异；心腔扩大和射血分数降低需超声或其他影像学确认。",
      "QRS 增宽、房室阻滞和心律失常与心衰严重程度相关。"
    ],
    mechanism:"心肌收缩功能下降、心室腔扩张，长期容量/压力负荷导致电重构和纤维化。传导系统受累可产生左束支阻滞、PR 延长和房性/室性心律失常。",
    note:"这是示例模式：窦速 + LBBB + 左室高电压。DCM 的诊断不能只靠心电图。"
  },
  {
    id:"pericarditis", group:"other", name:"急性心包炎", hr:90, rhythm:"窦性心律",
    pr:160, qrs:92, qt:350, pMode:"sinus", previewLead:"II",
    st:{I:.10,II:.15,III:.10,aVL:.10,aVF:.15,aVR:-.12,V1:.06,V2:.12,V3:.15,V4:.15,V5:.12,V6:.10},
    prSeg:{I:-.025,II:-.035,III:-.03,aVR:.045,aVL:-.025,aVF:-.03,V2:-.02,V3:-.025,V4:-.025,V5:-.02,V6:-.02},
    findings:[
      "广泛导联的 ST 段抬高，形态常呈凹面向上；aVR 可有对应性 ST 段压低。",
      "PR 段压低，aVR 可出现 PR 段抬高。",
      "除 aVR 外通常没有对应性 ST 段压低。",
      "需结合胸痛、发热、心包摩擦音、积液；与 STEMI 鉴别。"
    ],
    mechanism:"心包炎症累及心外膜下心肌，产生弥漫性损伤电流，使面向心包的多个导联同时出现 ST 抬高；心房损伤可产生 PR 段偏移。",
    note:"急性心包炎的 ST 抬高通常分布广泛、不按冠状动脉供血区域；这是与 STEMI 的重要区别。"
  },
  {
    id:"hyperkalemia", group:"other", name:"高钾血症", hr:65, rhythm:"窦性心律，室内传导延迟",
    pr:220, qrs:130, qt:450, pMode:"sinus", pScale:.45, tSigma:.032, previewLead:"V3", urgent:true,
    t:{I:.35,II:.60,III:.30,aVR:-.30,aVL:.25,aVF:.50,V1:.35,V2:.80,V3:.90,V4:.80,V5:.60,V6:.45},
    findings:[
      "T 波高尖、窄基底，V2–V4 常最明显。",
      "P 波低平或消失，PR 延长，QRS 增宽。",
      "重度高钾可进一步出现正弦波、室速、室颤或心脏骤停。",
      "这是需要紧急处理的电解质危急值。"
    ],
    mechanism:"细胞外钾升高使心肌细胞静息膜电位去极化，复极加速，形成高尖 T；同时快钠通道失活导致传导减慢，P 波变低、PR 延长、QRS 增宽。",
    note:"严重高钾的心电图可从“高尖 T”进展到“正弦波”，需要立即急诊处理。"
  }
];

const CONDITION_BY_ID = Object.fromEntries(CONDITIONS.map(c => [c.id, c]));

/* Reading steps */
const STEPS = [
  { n:"01", title:"先看标定与质量", text:"确认 25 mm/s、10 mm/mV：小格 = 0.04 s / 0.1 mV，大格 = 0.2 s / 0.5 mV。先排除导联脱落、基线漂移、肌电/交流电干扰。", side:"小格 0.04 s · 大格 0.2 s" },
  { n:"02", title:"心率", text:"规则心律：300 ÷ 相邻 R 波之间的大格数；不规则心律：数 10 秒内 QRS 数 × 6。低于 60 为心动过缓，高于 100 为心动过速。", side:"60–100 次/分" },
  { n:"03", title:"节律与 P 波", text:"RR 规则吗？每个 QRS 前都有 P 吗？P 在 I、II 直立、aVR 倒置吗？PR 固定吗？无 P、RR 绝对不齐，优先想到房颤。", side:"先找 P，再看 P 与 QRS 关系" },
  { n:"04", title:"间期：PR / QRS / QT", text:"PR 120–200 ms；QRS 80–100 ms，≥ 120 ms 提示室内传导延迟；QT 随心率变化，用 QTc 校正。", side:"PR 120–200 · QRS < 120" },
  { n:"05", title:"电轴与 R 波递增", text:"看 I 和 aVF 主波方向判断额面象限；胸导联从 V1 到 V4/V5，R 波逐渐增高；寻找病理性 Q 波和 R 波丢失。", side:"V1 主 S → V5/V6 主 R" },
  { n:"06", title:"P 与 QRS 形态", text:"P 高尖提示右房负荷，P 增宽提示左房负荷；QRS 宽、切迹、rsR'、深 S 提示束支阻滞；高电压提示肥厚；δ 波提示预激。", side:"形态要结合导联解剖" },
  { n:"07", title:"ST 段与 T 波", text:"以 PR 段为基线，评估 J 点和 ST 段偏移；按导联区域定位，注意对应性改变、PR 段偏移及 T 波方向。", side:"J 点后评估 · 看对应导联" },
  { n:"08", title:"综合与危急值", text:"把节律、传导、区域、复极整合起来；结合症状、肌钙蛋白、超声/影像。STEMI、VT、完全性房室阻滞、严重高钾先急救处理。", side:"先排除危急，再写描述" }
];

/* Wave atlas */
const ATLAS_TERMS = [
  { id:"P",   label:"P 波",   title:"P 波 · 心房除极", desc:"P 波是心房除极形成的正向波。正常在 I、II、aVF、V4–V6 直立，aVR 倒置。时限通常 < 120 ms；II 导联振幅 < 0.25 mV。P 波高尖提示右房负荷，增宽提示左房负荷。" },
  { id:"PR",  label:"PR 间期", title:"PR 间期 · 房室传导", desc:"从 P 波起点到 QRS 波起点，正常 120–200 ms。PR 延长（> 200 ms）见于一度房室阻滞；PR 缩短（< 120 ms）见于预激或交界性心律。PR 固定且每个 P 都下传，是一度房室阻滞的关键。" },
  { id:"Q",   label:"Q 波",   title:"Q 波 · 初始负向波", desc:"Q 波是 QRS 的第一个负向波。窄而小的间隔性 Q 波可见于正常，尤其在 I、aVL、V5、V6。宽 ≥ 40 ms、深 ≥ 1/4 R 波的 Q 波才考虑病理性 Q 波，需要结合导联和临床。" },
  { id:"R",   label:"R 波",   title:"R 波 · 第一个正向波", desc:"R 波是 QRS 的第一个正向波。正常胸导联从 V1 到 V4/V5 R 波逐渐增高，V3–V4 附近是移行区；V1 以 S 为主、V5/V6 以 R 为主。R 波递增不良可见于前壁梗死、LVH、右室肥大或导联位置问题。" },
  { id:"S",   label:"S 波",   title:"S 波 · R 后的负向波", desc:"S 波是 R 波之后的负向波。V1–V2 有深 S 是正常的；V5–V6 的 S 波应该较浅。V6 的宽 S 可见于右束支阻滞或右室负荷；V1 的深 S 可见于左室肥厚。" },
  { id:"ST",  label:"ST 段",  title:"ST 段 · 心室平台期", desc:"ST 段从 J 点（QRS 终点）到 T 波起点。它反映心室动作电位的平台期；以 PR 段为基线，在 J 点后 80 ms 评估抬高或压低。ST 抬高按导联区域定位，考虑 STEMI、心包炎、早期复极等；ST 压低常见于缺血、劳损或低钾。" },
  { id:"T",   label:"T 波",   title:"T 波 · 心室复极", desc:"T 波反映心室复极。正常 T 波方向与 QRS 主波一致，aVR 倒置、V1 可浅倒置。T 波高尖可见于高钾或超急性期缺血；T 波倒置可见于缺血、肥厚劳损、心肌病、束支阻滞继发改变等。" },
  { id:"U",   label:"U 波",   title:"U 波 · T 后小波", desc:"U 波是 T 波之后的小波，常与 T 同向。正常 U 波很小，V2–V3 较易看到。明显 U 波可见于低钾、心动过缓或某些药物；U 波不是每个导联都清晰。" },
  { id:"QRS", label:"QRS 波群", title:"QRS 波群 · 心室除极", desc:"从 Q 波/ R 波起点到 S 波终点，正常 80–100 ms。QRS 增宽到 ≥ 120 ms 提示室内传导延迟：束支阻滞、室性节律、起搏、预激或严重高钾等。看宽 QRS 时，一定要先确定是室上性还是室性。" },
  { id:"QT",  label:"QT 间期", title:"QT 间期 · 除极到复极", desc:"从 QRS 起点到 T 波终点。它随心率变化，通常用 Bazett 公式 QTc = QT / √RR 校正。QTc 延长（一般 > 450–460 ms，依性别和标准而异）可增加尖端扭转型室速风险，尤其伴晕厥时。" }
];

const ABNORMAL_WAVES = [
  { title:"病理性 Q 波", cond:"old-inferior-mi", lead:"III", desc:"宽而深的初始负向波，提示局部心肌瘢痕。" },
  { title:"ST 段抬高", cond:"stemi-inferior", lead:"II", desc:"J 点后 ST 段抬高；按导联区域定位梗死相关动脉。" },
  { title:"ST 段压低", cond:"ischemia", lead:"V5", desc:"水平/下斜型压低伴 T 倒置，可见于心内膜下缺血。" },
  { title:"T 波倒置", cond:"lvh", lead:"V6", desc:"侧壁导联 ST-T 劳损型改变，也可由缺血、心肌病等引起。" },
  { title:"高尖 T 波", cond:"hyperkalemia", lead:"V3", desc:"窄基底高尖 T，高钾血症的早期线索。" },
  { title:"δ 波", cond:"wpw", lead:"I", desc:"QRS 起始部顿挫、PR 缩短，提示房室旁路预激。" },
  { title:"房扑 F 波", cond:"flutter", lead:"II", desc:"连续锯齿状 F 波，房率约 300 次/分。" },
  { title:"房颤 f 波", cond:"afib", lead:"V1", desc:"P 波消失，基线见不规则细小 f 波，RR 绝对不齐。" },
  { title:"rsR' 型", cond:"rbbb", lead:"V1", desc:"V1 的“兔耳”形态，伴宽 QRS 和侧壁宽 S。" },
  { title:"宽大 QRS", cond:"lbbb", lead:"V6", desc:"侧壁宽大、切迹 R 波，左束支阻滞的典型表现。" },
  { title:"房室分离", cond:"avb3", lead:"II", desc:"P 波与 QRS 各自独立，PR 完全不固定。" },
  { title:"室性早搏", cond:"pvc-bigeminy", lead:"II", desc:"提前出现的宽大畸形 QRS，无相关 P，代偿间歇。" }
];

/* ============================================================
   WAVEFORM ENGINE
   ============================================================ */

const FS = 500;
const beatCache = new Map();
const sampleCache = new Map();

function makeBeats(cond, duration){
  const key = cond.id + "|" + duration;
  if (beatCache.has(key)) return beatCache.get(key);
  const beats = [];
  const addUntil = duration + 1.2;
  if (cond.beatPattern === "pvc-bigeminy"){
    const rr = 60 / cond.hr;
    let t = .32;
    while (t < addUntil){
      beats.push({ t, ectopic:false });
      beats.push({ t: t + rr * .55, ectopic:true });
      t += rr * 2;
    }
  } else if (cond.beatPattern === "afib"){
    const pattern = cond.rrPattern || [.62,.76,.52,.84,.48,.70,.58,.82,.50,.72,.60,.86];
    let t = .32, i = 0;
    while (t < addUntil){
      beats.push({ t, ectopic:false });
      t += pattern[i % pattern.length];
      i++;
    }
  } else {
    const rr = 60 / cond.hr;
    let t = .32;
    while (t < addUntil){
      beats.push({ t, ectopic:false });
      t += rr;
    }
  }
  beatCache.set(key, beats);
  return beats;
}

function makePBeats(cond, duration){
  const key = cond.id + "|p|" + duration;
  if (beatCache.has(key)) return beatCache.get(key);
  const out = [];
  if (cond.pMode === "independent"){
    const rr = 60 / (cond.pRate || cond.hr);
    let t = .18;
    while (t < duration + .8){
      out.push(t);
      t += rr;
    }
  }
  beatCache.set(key, out);
  return out;
}

function prof(cond, lead, key){
  let v = BASE[lead][key];
  if (cond[key] && Object.prototype.hasOwnProperty.call(cond[key], lead)) v = cond[key][lead];
  if (key === "p" && cond.pScale != null) v *= cond.pScale;
  return v;
}

function qrsComponents(cond, lead, dur, morph){
  const q = prof(cond, lead, "q");
  const r = prof(cond, lead, "r");
  const s = prof(cond, lead, "s");
  const d = dur;
  const comps = [];
  const push = (t, amp, sigma) => { if (Math.abs(amp) > 1e-6) comps.push({ t, amp, sigma }); };
  const normal = () => {
    push(-.25 * d, -q, d * .14);
    push(0, r, d * .16);
    push(.25 * d, -s, d * .14);
  };
  if (morph === "rbbb"){
    if (lead === "V1" || lead === "V2"){
      const rp = Math.max(.72, s * .78);
      push(-.34 * d, r * .55, d * .13);
      push(-.12 * d, -Math.max(s * .42, .18), d * .15);
      push(.22 * d, rp, d * .14);
    } else if (["I","aVL","V5","V6"].includes(lead)){
      push(-.25 * d, -q, d * .14);
      push(0, r, d * .14);
      push(.30 * d, -s * 1.4, d * .19);
    } else {
      normal();
    }
  } else if (morph === "lbbb"){
    if (["V1","V2","V3"].includes(lead)){
      push(-.22 * d, -q, d * .16);
      push(-.28 * d, r * .18, d * .15);
      push(.05 * d, -s, d * .23);
    } else if (["I","aVL","V5","V6"].includes(lead)){
      push(0, r, d * .20);
      push(.22 * d, r * .24, d * .18);
    } else {
      normal();
    }
  } else if (morph === "wpw"){
    normal();
    const dir = (r - s) >= 0 ? 1 : -1;
    push(-.32 * d, .14 * dir, d * .15);
  } else if (morph === "vt"){
    push(-.20 * d, -q, d * .20);
    push(0, r * 1.04, d * .24);
    push(.28 * d, -s * 1.08, d * .22);
  } else if (morph === "pvc"){
    push(-.14 * d, -q, d * .20);
    push(0, r * 1.18, d * .26);
    push(.27 * d, -Math.max(s * 1.05, .20), d * .25);
  } else {
    normal();
  }
  return comps;
}

function stWindow(t, start, end){
  if (end <= start) return 0;
  const sig = x => 1 / (1 + Math.exp(-x));
  return sig((t - start) / .014) - sig((t - end) / .014);
}

function addGaussian(arr, t0, amp, sigma, fs = FS){
  if (!amp) return;
  const n = arr.length;
  const lo = Math.max(0, Math.floor((t0 - 3.2 * sigma) * fs));
  const hi = Math.min(n - 1, Math.ceil((t0 + 3.2 * sigma) * fs));
  for (let i = lo; i <= hi; i++){
    const t = i / fs;
    const x = (t - t0) / sigma;
    arr[i] += amp * Math.exp(-.5 * x * x);
  }
}

function addST(arr, tStart, amp, start, end, fs = FS){
  if (!amp) return;
  const lo = Math.max(0, Math.floor((start - .06) * fs));
  const hi = Math.min(arr.length - 1, Math.ceil((end + .06) * fs));
  for (let i = lo; i <= hi; i++){
    arr[i] += amp * stWindow(i / fs, start, end);
  }
}

function flutterWave(cond, lead, t){
  const amp = FLUTTER_AMP[lead] || 0;
  if (!amp) return 0;
  const leadIndex = LEAD_ORDER.indexOf(lead);
  const phase = ((t * 5 + leadIndex * .071) % 1 + 1) % 1;
  const tri = phase < .5 ? phase * 2 : 2 - phase * 2;
  return amp * (tri * 2 - 1);
}

function fibWave(cond, lead, t){
  const amp = FIB_AMP[lead] || 0;
  if (!amp) return 0;
  const k = LEAD_ORDER.indexOf(lead);
  const a = Math.sin(t * 2 * Math.PI * 4.7 + k * 1.13);
  const b = Math.sin(t * 2 * Math.PI * 6.3 + k * .71 + 1.4);
  const c = Math.sin(t * 2 * Math.PI * 8.1 + k * 1.91 + .3);
  return amp * (a * .56 + b * .30 + c * .14);
}

function getSamples(cond, lead, duration = 10){
  const key = cond.id + "|" + lead + "|" + duration;
  if (sampleCache.has(key)) return sampleCache.get(key);
  const n = Math.floor(duration * FS) + 1;
  const arr = new Float32Array(n);
  const pSigma = .025;
  const beats = makeBeats(cond, duration);
  const pBeats = makePBeats(cond, duration);
  const pAmp = prof(cond, lead, "p");
  const baseQrs = (cond.normalQrs || cond.qrs) / 1000;
  const qrsBase = cond.qrs / 1000;
  const qtBase = cond.qt / 1000;
  const tSigma = cond.tSigma || .05;
  const addU = cond.pMode === "sinus" && cond.u !== false;

  if (cond.pMode === "flutter"){
    for (let i = 0; i < n; i++) arr[i] += flutterWave(cond, lead, i / FS);
  } else if (cond.beatPattern === "afib"){
    for (let i = 0; i < n; i++) arr[i] += fibWave(cond, lead, i / FS);
  }

  if (cond.pMode === "independent"){
    for (const pt of pBeats) addGaussian(arr, pt, pAmp, pSigma);
  }

  for (const beat of beats){
    const ectopic = !!beat.ectopic;
    const morph = ectopic ? "pvc" : (cond.qrsMorph || "normal");
    const qrsDur = ectopic ? .16 : baseQrs;
    const qrsOn = -qrsDur / 2;
    const qrsOff = qrsDur / 2;
    const pr = (cond.pr == null ? 160 : cond.pr) / 1000;
    const pCenter = qrsOn - pr + 2 * pSigma;
    const qt = ectopic ? .45 : qtBase;
    const tEnd = qrsOn + qt;
    const tCenter = tEnd - 1.3 * tSigma;
    const stStart = qrsOff + .008;
    const stEnd = tCenter - 1.6 * tSigma;
    const uCenter = tEnd + .08;

    if (cond.pMode === "sinus" && !ectopic){
      addGaussian(arr, beat.t + pCenter, pAmp, pSigma);
      const prSeg = (cond.prSeg && cond.prSeg[lead]) || 0;
      if (prSeg){
        const pEnd = pCenter + 1.9 * pSigma;
        addST(arr, beat.t, prSeg, beat.t + pEnd, beat.t + qrsOn);
      }
    }

    const qrs = qrsComponents(cond, lead, qrsDur, morph);
    // QRS component times are already relative to the R peak.
    for (const c of qrs) addGaussian(arr, beat.t + c.t, c.amp, c.sigma);

    const stAmp = (cond.st && cond.st[lead]) || 0;
    if (stAmp) addST(arr, beat.t, stAmp, beat.t + stStart, beat.t + stEnd);

    let tAmp = prof(cond, lead, "t");
    if (ectopic){
      const net = prof(cond, lead, "r") - prof(cond, lead, "s") - prof(cond, lead, "q");
      tAmp = -Math.sign(net || 1) * Math.max(.12, Math.abs(tAmp));
    }
    addGaussian(arr, beat.t + tCenter, tAmp, tSigma);

    if (addU && !ectopic && U_BASE[lead]){
      addGaussian(arr, beat.t + uCenter, U_BASE[lead], .028);
    }
  }

  // Small deterministic lead-to-lead phase helps the limb leads satisfy Einthoven's law in structure, without adding noise.
  sampleCache.set(key, arr);
  return arr;
}

function getMonitorSamples(cond){
  const key = cond.id + "|monitor";
  if (sampleCache.has(key)) return sampleCache.get(key);
  const out = {};
  for (const lead of LEAD_ORDER) out[lead] = getSamples(cond, lead, 10);
  sampleCache.set(key, out);
  return out;
}

function maxAbs(samples){
  let m = 0;
  for (let i = 0; i < samples.length; i++){
    const v = Math.abs(samples[i]);
    if (v > m) m = v;
  }
  return m;
}

function calcAxis(cond){
  const rI = prof(cond, "I", "r"), sI = prof(cond, "I", "s"), qI = prof(cond, "I", "q");
  const rF = prof(cond, "aVF", "r"), sF = prof(cond, "aVF", "s"), qF = prof(cond, "aVF", "q");
  const netI = rI - sI - qI;
  const netF = rF - sF - qF;
  let deg = Math.atan2(netF, netI) / D2R;
  if (netI === 0 && netF === 0) deg = 0;
  deg = Math.round(deg);
  let type = "正常";
  if (deg < -30 && deg >= -90) type = "左偏";
  else if (deg < -90 || deg > 180) type = "极度右偏";
  else if (deg > 90) type = "右偏";
  else if (deg < -90) type = "极度右偏";
  return { deg, type };
}

function qtcFor(cond){
  const rr = 60 / cond.hr;
  return cond.qt / Math.sqrt(rr);
}

/* ============================================================
   CANVAS HELPERS
   ============================================================ */

function fitCanvas(canvas, ctx){
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const r = canvas.getBoundingClientRect();
  const w = Math.max(1, Math.round(r.width));
  const h = Math.max(1, Math.round(r.height));
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)){
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { w, h };
}

function drawGrid(ctx, x, y, w, h, pxPerMM, opts = {}){
  const minor = opts.minor || "rgba(104,156,208,.07)";
  const major = opts.major || "rgba(104,156,208,.14)";
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= w + .01; gx += pxPerMM){
    const majorLine = Math.round(gx / pxPerMM) % 5 === 0;
    ctx.strokeStyle = majorLine ? major : minor;
    ctx.beginPath(); ctx.moveTo(x + gx, y); ctx.lineTo(x + gx, y + h); ctx.stroke();
  }
  for (let gy = 0; gy <= h + .01; gy += pxPerMM){
    const majorLine = Math.round(gy / pxPerMM) % 5 === 0;
    ctx.strokeStyle = majorLine ? major : minor;
    ctx.beginPath(); ctx.moveTo(x, y + gy); ctx.lineTo(x + w, y + gy); ctx.stroke();
  }
  ctx.restore();
}

function drawTrace(ctx, samples, tStart, tSpan, x, w, baseY, pxPerMV){
  const i0 = Math.max(0, Math.floor(tStart * FS));
  const i1 = Math.min(samples.length - 1, Math.ceil((tStart + tSpan) * FS));
  ctx.beginPath();
  for (let i = i0; i <= i1; i++){
    const t = i / FS;
    const px = x + ((t - tStart) / tSpan) * w;
    const py = baseY - samples[i] * pxPerMV;
    if (i === i0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

function drawMiniWave(canvas, cond, lead, color){
  const ctx = canvas.getContext("2d");
  const { w, h } = fitCanvas(canvas, ctx);
  ctx.clearRect(0, 0, w, h);
  const samples = getSamples(cond, lead, 2.5);
  const peak = Math.max(.25, maxAbs(samples));
  const pad = 8;
  const baseY = h * .58;
  const scale = (h * .40) / peak;
  ctx.strokeStyle = "rgba(155,194,238,.12)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, baseY); ctx.lineTo(w, baseY); ctx.stroke();
  ctx.strokeStyle = color || "#5ee7ff";
  ctx.lineWidth = 1.7;
  ctx.lineJoin = "round";
  drawTrace(ctx, samples, 0, 2.5, 0, w, baseY, scale);
}

/* ============================================================
   STATE + INIT
   ============================================================ */

const state = {
  conditionId: "normal",
  selectedLead: "II",
  filter: "all",
  atlasTerm: "P",
  vectorAngle: 60,
  vectorDrag: false,
  layout: null
};

let monitorSamples = null;
let monitorGain = 1;
let miniDrawn = false;

const canvasEls = {};

function init(){
  canvasEls.twelve = $("#twelve");
  canvasEls.vector = $("#vectorWheel");
  canvasEls.atlas = $("#beatAtlas");
  buildConditionSelect();
  buildFilters();
  buildSteps();
  buildLeadTable();
  buildCaseGroups();
  bindMonitor();
  bindVector();
  buildAtlas();
  drawAtlas();
  bindAtlas();
  buildWaveGallery();
  bindNav();
  bindCaseControls();
  selectCondition(state.conditionId, { scroll:false, rerender:true });
  drawVector();
  window.addEventListener("resize", debounce(() => {
    drawMonitor();
    drawAtlas();
    drawVector();
  }, 120));
  exposeDebug();
}

function debounce(fn, ms){
  let t = null;
  return function(){ clearTimeout(t); t = setTimeout(() => fn(), ms); };
}

function currentCondition(){
  return CONDITION_BY_ID[state.conditionId] || CONDITIONS[0];
}

function groupColor(id){
  return (GROUP_BY_ID[id] && GROUP_BY_ID[id].color) || "#5ee7ff";
}

/* ============================================================
   CONDITION SELECT / CASE PANEL
   ============================================================ */

function buildConditionSelect(){
  const sel = $("#conditionSelect");
  sel.innerHTML = "";
  for (const g of GROUPS){
    const items = CONDITIONS.filter(c => c.group === g.id);
    if (!items.length) continue;
    const og = document.createElement("optgroup");
    og.label = g.label;
    for (const c of items){
      const opt = document.createElement("option");
      opt.value = c.id;
      opt.textContent = c.name + (c.urgent ? "  ·  危急" : "");
      og.appendChild(opt);
    }
    sel.appendChild(og);
  }
  sel.addEventListener("change", () => {
    selectCondition(sel.value, { scroll:false, rerender:false });
  });
}

function bindCaseControls(){
  $("#prevCase").addEventListener("click", () => cycleCondition(-1));
  $("#nextCase").addEventListener("click", () => cycleCondition(1));
}

function cycleCondition(dir){
  const i = CONDITIONS.findIndex(c => c.id === state.conditionId);
  const next = (i + dir + CONDITIONS.length) % CONDITIONS.length;
  selectCondition(CONDITIONS[next].id, { scroll:false, rerender:false });
}

function selectCondition(id, opts = {}){
  const cond = CONDITION_BY_ID[id];
  if (!cond) return;
  state.conditionId = id;
  const sel = $("#conditionSelect");
  if (sel.value !== id) sel.value = id;
  monitorSamples = getMonitorSamples(cond);
  renderCasePanel(cond);
  renderLeadFocus();
  drawMonitor();
  updateActiveTiles();
  if (opts.scroll) scrollToSection("lab");
}

function renderCasePanel(cond){
  const g = GROUP_BY_ID[cond.group];
  const kicker = $("#caseGroup");
  kicker.textContent = g ? g.label : "";
  kicker.style.color = g ? g.color : "";
  $("#caseName").textContent = cond.name;
  const tags = $("#caseTags");
  tags.innerHTML = "";
  const groupTag = document.createElement("span");
  groupTag.className = "tag group";
  groupTag.textContent = g ? g.label : "病例";
  groupTag.style.color = g ? g.color : "";
  tags.appendChild(groupTag);
  if (cond.urgent){
    const u = document.createElement("span");
    u.className = "tag urgent";
    u.textContent = "危急心电图";
    tags.appendChild(u);
  }
  const sim = document.createElement("span");
  sim.className = "tag";
  sim.textContent = "教学模拟";
  tags.appendChild(sim);

  const axis = calcAxis(cond);
  const qtc = qtcFor(cond);
  const prValue = cond.prText || (cond.pMode === "none" || cond.pMode === "flutter" ? "—" : cond.pMode === "independent" ? "分离" : String(cond.pr));
  const prUnit = cond.prText ? "" : (cond.pr == null ? "" : "ms");
  const measures = [
    { label: cond.hrLabel || "心率", value: String(cond.hr), unit: "bpm", cls: cond.hr < 40 || cond.hr > 150 ? "alert" : (cond.hr < 60 || cond.hr > 100 ? "warn" : "ok") },
    { label: "PR 间期", value: prValue, unit: prUnit, cls: cond.pr == null ? "" : (cond.pr > 200 ? "warn" : (cond.pr < 120 ? "warn" : "ok")) },
    { label: "QRS 时限", value: cond.qrsText || String(cond.qrs), unit: cond.qrsText ? "" : "ms", cls: cond.qrs >= 120 ? "warn" : "ok" },
    { label: "QT / QTc", value: cond.qtText || (cond.qt + " / " + Math.round(qtc)), unit: cond.qtText ? "" : "ms", cls: cond.qtText ? "" : (qtc > 460 ? "warn" : "ok") },
    { label: "额面电轴", value: (axis.deg > 0 ? "+" : "") + axis.deg + "°", unit: axis.type, cls: axis.type === "正常" ? "ok" : "warn" },
    { label: "节律", value: cond.rhythm, unit: "", cls: "" }
  ];
  const grid = $("#measureGrid");
  grid.innerHTML = "";
  for (const m of measures){
    const d = document.createElement("div");
    d.className = "measure" + (m.label === "节律" ? " wide" : "");
    d.innerHTML = '<span></span><b><span></span><small></small></b>';
    d.querySelector("span").textContent = m.label;
    const b = d.querySelector("b");
    b.className = m.cls;
    b.querySelector("span").textContent = m.value;
    b.querySelector("small").textContent = m.unit ? (" " + m.unit) : "";
    grid.appendChild(d);
  }

  const fl = $("#caseFindings");
  fl.innerHTML = "";
  for (const f of cond.findings){
    const li = document.createElement("li");
    li.textContent = f;
    fl.appendChild(li);
  }
  $("#caseMechanism").textContent = cond.mechanism;
  $("#caseFooter").textContent = cond.note || "教学模拟波形 · 不能替代临床诊断。";
}

function renderLeadFocus(){
  const info = LEAD_INFO[state.selectedLead] || LEAD_INFO.II;
  $("#leadFocus").textContent = "当前导联：" + state.selectedLead + " · " + info.territory;
  $$("#leadTable .lead-tile").forEach(b => b.classList.toggle("active", b.dataset.lead === state.selectedLead));
}

/* ============================================================
   12-LEAD MONITOR
   ============================================================ */

function bindMonitor(){
  const cv = canvasEls.twelve;
  cv.addEventListener("click", e => {
    if (!state.layout) return;
    const r = cv.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const m = state.layout;
    if (x < 0 || y < 0 || x > r.width || y > r.height) return;
    if (y > m.rhythmY - 6){
      state.selectedLead = "II";
      renderLeadFocus();
      drawMonitor();
      markLeadTable();
      return;
    }
    const col = Math.floor(x / m.colW);
    const row = Math.floor((y - m.top) / m.rowH);
    if (col < 0 || col >= m.cols || row < 0 || row >= m.rows) return;
    const lead = m.grid[row] && m.grid[row][col];
    if (lead){
      state.selectedLead = lead;
      renderLeadFocus();
      drawMonitor();
      markLeadTable();
    }
  });
}

function markLeadTable(){
  $$("#leadTable .lead-tile").forEach(b => b.classList.toggle("active", b.dataset.lead === state.selectedLead));
  drawVector();
}

function getMonitorLayout(w){
  const mobile = w < 820;
  const cols = mobile ? 2 : 4;
  const rows = mobile ? 6 : 3;
  const desktopGrid = [
    ["I","aVR","V1","V4"],
    ["II","aVL","V2","V5"],
    ["III","aVF","V3","V6"]
  ];
  const mobileGrid = [
    ["I","V1"],["II","V2"],["III","V3"],["aVR","V4"],["aVL","V5"],["aVF","V6"]
  ];
  return { mobile, cols, rows, grid: mobile ? mobileGrid : desktopGrid };
}

function drawMonitor(){
  const cv = canvasEls.twelve;
  const ctx = cv.getContext("2d");
  const parent = cv.parentElement;
  const parentW = parent ? parent.clientWidth : 900;
  const layout = getMonitorLayout(parentW);
  cv.style.height = layout.mobile ? "900px" : "700px";
  const { w, h } = fitCanvas(cv, ctx);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#050b14";
  ctx.fillRect(0, 0, w, h);
  const cond = currentCondition();
  const samples = monitorSamples || getMonitorSamples(cond);
  const top = 10, bottom = 10;
  const rhythmH = layout.mobile ? 112 : 112;
  const rhythmGap = 12;
  const cellW = w / layout.cols;
  const rowH = (h - top - bottom - rhythmH - rhythmGap) / layout.rows;
  const rhythmY = top + layout.rows * rowH + rhythmGap;
  const rhythmFullW = w;
  const timeSpan = 2.5;
  const pxPerMM = cellW / (timeSpan * 25);
  const pxPerMVStandard = pxPerMM * 10;

  let peak = 0;
  for (const l of LEAD_ORDER) peak = Math.max(peak, maxAbs(samples[l]));
  let gain = 1;
  if (peak * pxPerMVStandard > rowH * .43) gain = .5;
  if (peak * pxPerMVStandard * gain > rowH * .43) gain = .25;
  monitorGain = gain;
  const pxPerMV = pxPerMVStandard * gain;
  const gainLabel = Math.round(gain * 10) + " mm/mV";
  const gl = $("#gainLabel");
  if (gl) gl.textContent = gainLabel;

  // Cells
  for (let col = 0; col < layout.cols; col++){
    for (let row = 0; row < layout.rows; row++){
      const x = col * cellW;
      const y = top + row * rowH;
      const lead = layout.grid[row][col];
      const tStart = layout.mobile ? 0 : col * timeSpan;
      const selected = lead === state.selectedLead;
      if (selected){
        ctx.fillStyle = "rgba(255,200,87,.055)";
        ctx.fillRect(x, y, cellW, rowH);
      }
      drawGrid(ctx, x, y, cellW, rowH, pxPerMM);
      // selected left accent
      if (selected){
        ctx.fillStyle = "rgba(255,200,87,.65)";
        ctx.fillRect(x, y, 2, rowH);
      }
      // baseline
      ctx.strokeStyle = "rgba(164,201,239,.10)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, y + rowH * .56);
      ctx.lineTo(x + cellW, y + rowH * .56);
      ctx.stroke();
      // waveform
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + 1, y, cellW - 2, rowH);
      ctx.clip();
      ctx.strokeStyle = selected ? "#ffc857" : "rgba(104,230,255,.86)";
      ctx.lineWidth = selected ? 1.8 : 1.35;
      ctx.lineJoin = "round";
      drawTrace(ctx, samples[lead], tStart, timeSpan, x, cellW, y + rowH * .56, pxPerMV);
      ctx.restore();
      // label
      ctx.font = '600 11.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = selected ? "#ffdd99" : "rgba(158,191,224,.78)";
      ctx.fillText(lead, x + 8, y + 6);
      if (selected){
        ctx.font = '500 9.5px "Segoe UI","Microsoft YaHei",sans-serif';
        ctx.fillStyle = "rgba(255,221,153,.55)";
        ctx.fillText(LEAD_INFO[lead].territory, x + 8, y + 21);
      }
    }
  }

  // Rhythm strip
  const stripY = rhythmY;
  ctx.fillStyle = "rgba(255,200,87,.035)";
  ctx.fillRect(0, stripY, rhythmFullW, rhythmH);
  drawGrid(ctx, 0, stripY, rhythmFullW, rhythmH, rhythmFullW / (10 * 25));
  ctx.strokeStyle = "rgba(164,201,239,.10)";
  ctx.beginPath();
  ctx.moveTo(0, stripY + rhythmH * .55);
  ctx.lineTo(rhythmFullW, stripY + rhythmH * .55);
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, stripY, rhythmFullW, rhythmH);
  ctx.clip();
  ctx.strokeStyle = "rgba(104,230,255,.82)";
  ctx.lineWidth = 1.35;
  ctx.lineJoin = "round";
  drawTrace(ctx, samples.II, 0, 10, 0, rhythmFullW, stripY + rhythmH * .55, pxPerMV);
  ctx.restore();
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "rgba(158,191,224,.8)";
  ctx.fillText("II · 节律条 · 10 s", 8, stripY + 6);

  // Divider
  ctx.strokeStyle = "rgba(150,190,230,.12)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, top + layout.rows * rowH + 6);
  ctx.lineTo(w, top + layout.rows * rowH + 6);
  ctx.stroke();

  state.layout = { cols: layout.cols, rows: layout.rows, grid: layout.grid, colW: cellW, rowH, top, rhythmY, rhythmH, mobile: layout.mobile };
}

/* ============================================================
   READ STEPS + LEAD TABLE + DISEASE LIBRARY
   ============================================================ */

function buildSteps(){
  const root = $("#stepsGrid");
  root.innerHTML = "";
  for (const s of STEPS){
    const d = document.createElement("article");
    d.className = "card step";
    d.innerHTML = '<div class="step-top"><span class="step-num"></span></div><h3 class="step-title"></h3><p class="step-text"></p><div class="step-side"></div>';
    d.querySelector(".step-num").textContent = s.n;
    d.querySelector(".step-title").textContent = s.title;
    d.querySelector(".step-text").textContent = s.text;
    d.querySelector(".step-side").textContent = s.side;
    root.appendChild(d);
  }
}

function buildLeadTable(){
  const root = $("#leadTable");
  root.innerHTML = "";
  for (const lead of LEAD_ORDER){
    const info = LEAD_INFO[lead];
    const b = document.createElement("button");
    b.type = "button";
    b.className = "lead-tile";
    b.dataset.lead = lead;
    b.innerHTML = '<div class="lead-tile-top"><b></b><small></small></div><p></p><em></em>';
    b.querySelector("b").textContent = lead;
    b.querySelector("small").textContent = info.territory;
    b.querySelector("p").textContent = info.view + " · 正常 QRS：" + info.qrs;
    b.querySelector("em").textContent = info.place;
    b.addEventListener("click", () => {
      state.selectedLead = lead;
      renderLeadFocus();
      drawMonitor();
      markLeadTable();
    });
    root.appendChild(b);
  }
}

function buildFilters(){
  const root = $("#caseFilter");
  root.innerHTML = "";
  const all = document.createElement("button");
  all.type = "button"; all.dataset.group = "all"; all.textContent = "全部 " + CONDITIONS.length;
  all.classList.add("on");
  all.addEventListener("click", () => setFilter("all"));
  root.appendChild(all);
  for (const g of GROUPS){
    const n = CONDITIONS.filter(c => c.group === g.id).length;
    if (!n) continue;
    const b = document.createElement("button");
    b.type = "button"; b.dataset.group = g.id; b.textContent = g.label + " " + n;
    b.addEventListener("click", () => setFilter(g.id));
    root.appendChild(b);
  }
}

function setFilter(group){
  state.filter = group;
  $$("#caseFilter button").forEach(b => b.classList.toggle("on", b.dataset.group === group));
  $$("#caseGroups .case-group").forEach(sec => {
    sec.hidden = !(group === "all" || sec.dataset.group === group);
  });
}

function buildCaseGroups(){
  const root = $("#caseGroups");
  root.innerHTML = "";
  for (const g of GROUPS){
    const items = CONDITIONS.filter(c => c.group === g.id);
    if (!items.length) continue;
    const sec = document.createElement("section");
    sec.className = "case-group";
    sec.dataset.group = g.id;
    const h = document.createElement("h3");
    h.className = "group-heading";
    h.innerHTML = '<i></i><span></span>';
    h.querySelector("i").style.background = g.color;
    h.querySelector("span").textContent = g.label + " · " + items.length;
    sec.appendChild(h);
    const grid = document.createElement("div");
    grid.className = "case-grid";
    for (const c of items){
      const card = document.createElement("button");
      card.type = "button";
      card.className = "case-tile";
      card.dataset.cond = c.id;
      card.innerHTML = '<canvas></canvas><div class="case-tile-body"><div class="case-tile-meta"><span></span><span class="urgent"></span></div><h3></h3><p></p></div>';
      card.querySelector(".case-tile-meta span:first-child").textContent = (GROUP_BY_ID[c.group] || {}).label || c.group;
      if (c.urgent) card.querySelector(".urgent").textContent = "危急"; else card.querySelector(".urgent").remove();
      card.querySelector("h3").textContent = c.name;
      card.querySelector("p").textContent = c.findings[0];
      card.addEventListener("click", () => selectCondition(c.id, { scroll:true, rerender:false }));
      grid.appendChild(card);
    }
    sec.appendChild(grid);
    root.appendChild(sec);
  }
  // draw mini previews after they are in the DOM
  requestAnimationFrame(() => {
    $$("#caseGroups .case-tile").forEach(card => {
      const c = CONDITION_BY_ID[card.dataset.cond];
      const cv = card.querySelector("canvas");
      const lead = c.previewLead || "II";
      drawMiniWave(cv, c, lead, groupColor(c.group));
    });
    miniDrawn = true;
  });
}

function updateActiveTiles(){
  $$("#caseGroups .case-tile").forEach(card => {
    card.classList.toggle("active", card.dataset.cond === state.conditionId);
  });
}

/* ============================================================
   WAVE GALLERY
   ============================================================ */

function buildWaveGallery(){
  const root = $("#waveGallery");
  root.innerHTML = "";
  for (const item of ABNORMAL_WAVES){
    const b = document.createElement("button");
    b.type = "button";
    b.className = "wave-card";
    b.dataset.cond = item.cond;
    b.innerHTML = '<canvas></canvas><div class="wave-card-body"><b></b><span></span></div>';
    b.querySelector("b").textContent = item.title;
    b.querySelector("span").textContent = item.desc;
    b.addEventListener("click", () => selectCondition(item.cond, { scroll:true, rerender:false }));
    root.appendChild(b);
  }
  requestAnimationFrame(() => {
    $$("#waveGallery .wave-card").forEach(card => {
      const item = ABNORMAL_WAVES.find(x => x.cond === card.dataset.cond);
      const c = CONDITION_BY_ID[item.cond];
      const cv = card.querySelector("canvas");
      drawMiniWave(cv, c, item.lead, groupColor(c.group));
    });
  });
}

/* ============================================================
   WAVE ATLAS
   ============================================================ */

let atlasSamples = null;

function buildAtlas(){
  const root = $("#atlasTabs");
  root.innerHTML = "";
  for (const term of ATLAS_TERMS){
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = term.label;
    b.dataset.term = term.id;
    b.addEventListener("click", () => {
      state.atlasTerm = term.id;
      syncAtlasTabs();
      drawAtlas();
    });
    root.appendChild(b);
  }
  const normal = CONDITION_BY_ID.normal;
  atlasSamples = getSamples(normal, "II", 2.5);
  syncAtlasTabs();
  updateAtlasDesc();
}

function bindAtlas(){
  // no extra listeners; buttons bound in buildAtlas
}

function syncAtlasTabs(){
  $$("#atlasTabs button").forEach(b => b.classList.toggle("on", b.dataset.term === state.atlasTerm));
}

function updateAtlasDesc(){
  const term = ATLAS_TERMS.find(t => t.id === state.atlasTerm) || ATLAS_TERMS[0];
  const el = $("#atlasDesc");
  el.innerHTML = "<b></b><span></span>";
  el.querySelector("b").textContent = term.title;
  el.querySelector("span").textContent = term.desc;
}

function normalBeatGeometry(){
  const cond = CONDITION_BY_ID.normal;
  const qrsDur = cond.qrs / 1000;
  const qrsOn = -.5 * qrsDur, qrsOff = .5 * qrsDur;
  const pr = cond.pr / 1000;
  const pSigma = .025;
  const pCenter = qrsOn - pr + 2 * pSigma;
  const qt = cond.qt / 1000;
  const tEnd = qrsOn + qt;
  const tSigma = cond.tSigma || .05;
  const tCenter = tEnd - 1.3 * tSigma;
  const stStart = qrsOff + .008;
  const stEnd = tCenter - 1.6 * tSigma;
  return {
    qrsDur, qrsOn, qrsOff, pr, pSigma, pCenter,
    pOnset: pCenter - 1.9 * pSigma, pEnd: pCenter + 1.9 * pSigma,
    qt, tEnd, tSigma, tCenter,
    stStart, stEnd,
    uCenter: tEnd + .08,
    qOn: qrsOn, qOff: qrsOff,
    qCenter: -0.25 * qrsDur, rCenter: 0, sCenter: .25 * qrsDur
  };
}

function atlasRanges(){
  const g = normalBeatGeometry();
  return {
    P: [g.pOnset, g.pEnd],
    PR: [g.pOnset, g.qrsOn],
    Q: [g.qrsOn, g.qCenter + .015],
    R: [g.rCenter - .015, g.rCenter + .015],
    S: [g.sCenter - .015, g.sCenter + .02],
    ST: [g.qrsOff, g.stEnd],
    T: [g.tCenter - 2 * g.tSigma, g.tCenter + 2 * g.tSigma],
    U: [g.uCenter - .06, g.uCenter + .06],
    QRS: [g.qrsOn, g.qrsOff],
    QT: [g.qrsOn, g.tEnd]
  };
}

function drawAtlas(){
  const cv = canvasEls.atlas;
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const { w, h } = fitCanvas(cv, ctx);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#050b14";
  ctx.fillRect(0, 0, w, h);
  const winStart = 0, winEnd = 2.5;
  const pxPerMM = w / (winEnd * 25);
  const atlasPeak = Math.max(.9, maxAbs(atlasSamples));
  let gain = 1;
  if (atlasPeak * pxPerMM * 10 > h * .50) gain = .5;
  if (atlasPeak * pxPerMM * 10 * gain > h * .50) gain = .25;
  const pxPerMV = pxPerMM * 10 * gain;
  const baseY = h * .58;
  drawGrid(ctx, 0, 0, w, h, pxPerMM);
  ctx.strokeStyle = "rgba(164,201,239,.10)";
  ctx.beginPath(); ctx.moveTo(0, baseY); ctx.lineTo(w, baseY); ctx.stroke();
  ctx.strokeStyle = "rgba(94,231,255,.92)";
  ctx.lineWidth = 1.8;
  ctx.lineJoin = "round";
  drawTrace(ctx, atlasSamples, winStart, winEnd, 0, w, baseY, pxPerMV);

  const r = .32;
  const term = state.atlasTerm;
  const ranges = atlasRanges();
  const band = ranges[term];
  if (band){
    const x1 = ((band[0] + r) / (winEnd - winStart)) * w;
    const x2 = ((band[1] + r) / (winEnd - winStart)) * w;
    ctx.fillStyle = "rgba(255,200,87,.12)";
    ctx.fillRect(x1, 8, Math.max(2, x2 - x1), h - 16);
    ctx.strokeStyle = "rgba(255,200,87,.85)";
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x1, 8); ctx.lineTo(x1, h - 8); ctx.moveTo(x2, 8); ctx.lineTo(x2, h - 8); ctx.stroke();
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillStyle = "#ffdd99";
    const label = term;
    const tx = clamp((x1 + x2) / 2, 17, w - 17);
    ctx.fillText(label, tx, 12);
  }

  // basic persistent labels
  const g = normalBeatGeometry();
  const labelAt = (text, tRel, y, color) => {
    const x = ((tRel + r) / (winEnd - winStart)) * w;
    if (x < 10 || x > w - 10) return;
    ctx.font = '500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    ctx.textAlign = "center"; ctx.textBaseline = "top";
    ctx.fillStyle = color || "rgba(157,189,223,.62)";
    ctx.fillText(text, x, y);
  };
  labelAt("P", g.pCenter, h - 42);
  labelAt("QRS", 0.01, h - 42);
  labelAt("T", g.tCenter, h - 42);
  labelAt("U", g.uCenter, h - 25);
  // calibration note
  ctx.font = '500 9.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textAlign = "right"; ctx.textBaseline = "bottom";
  ctx.fillStyle = "rgba(126,148,176,.7)";
  ctx.fillText("25 mm/s · " + Math.round(gain * 10) + " mm/mV", w - 9, h - 7);
  updateAtlasDesc();
}

/* ============================================================
   VECTOR WHEEL
   ============================================================ */

function vectorType(angle){
  const a = ((angle + 180) % 360 + 360) % 360 - 180;
  if (a >= -30 && a <= 90) return { label: "正常", color: "#66e3a5" };
  if (a < -30 && a >= -90) return { label: "左偏", color: "#ffc857" };
  if (a > 90 && a <= 180) return { label: "右偏", color: "#ffc857" };
  return { label: "极度右偏", color: "#ff6b8a" };
}

function bindVector(){
  const cv = canvasEls.vector;
  if (!cv) return;
  const setFromEvent = e => {
    const r = cv.getBoundingClientRect();
    const dx = e.clientX - r.left - r.width / 2;
    const dy = e.clientY - r.top - r.height / 2;
    let a = Math.atan2(dy, dx) / D2R;
    if (a > 180) a -= 360;
    state.vectorAngle = a;
    drawVector();
  };
  cv.addEventListener("pointerdown", e => {
    state.vectorDrag = true;
    cv.classList.add("drag");
    try { cv.setPointerCapture(e.pointerId); } catch(err){}
    setFromEvent(e);
  });
  cv.addEventListener("pointermove", e => { if (state.vectorDrag) setFromEvent(e); });
  const end = () => { state.vectorDrag = false; cv.classList.remove("drag"); };
  cv.addEventListener("pointerup", end);
  cv.addEventListener("pointercancel", end);
}

function drawVector(){
  const cv = canvasEls.vector;
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const { w, h } = fitCanvas(cv, ctx);
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#050b14";
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2, R = Math.min(w, h) * .34;
  // soft center
  const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.35);
  glow.addColorStop(0, "rgba(45,103,186,.12)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow; ctx.fillRect(0, 0, w, h);
  // rings
  ctx.strokeStyle = "rgba(140,180,230,.13)";
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(cx, cy, R * .92, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, R * .46, 0, Math.PI * 2); ctx.stroke();
  for (let deg = -180; deg < 180; deg += 15){
    const major = deg % 30 === 0;
    const a = deg * D2R;
    const r0 = R * (major ? .86 : .89), r1 = R * .92;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
    ctx.strokeStyle = major ? "rgba(150,190,240,.30)" : "rgba(150,190,240,.13)";
    ctx.lineWidth = major ? 1.3 : 1;
    ctx.stroke();
  }
  // axes
  for (const lead of ["I","II","III","aVR","aVL","aVF"]){
    const angle = { I:0, II:60, III:120, aVR:-150, aVL:-30, aVF:90 }[lead];
    const a = angle * D2R;
    const x1 = cx + Math.cos(a) * R, y1 = cy + Math.sin(a) * R;
    const x0 = cx - Math.cos(a) * R, y0 = cy - Math.sin(a) * R;
    const active = lead === state.selectedLead;
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
    ctx.strokeStyle = active ? "rgba(255,200,87,.55)" : "rgba(150,190,240,.20)";
    ctx.lineWidth = active ? 1.5 : 1;
    ctx.setLineDash(active ? [] : [3,5]);
    ctx.stroke(); ctx.setLineDash([]);
    drawArrow(ctx, cx + Math.cos(a) * R * .78, cy + Math.sin(a) * R * .78, cx + Math.cos(a) * R, cy + Math.sin(a) * R, active ? "#ffc857" : "rgba(150,190,240,.45)", 1.3, 7);
    ctx.font = (active ? "700 " : "600 ") + (lead === "aVR" || lead === "aVL" || lead === "aVF" ? 11 : 13) + 'px "Segoe UI",sans-serif';
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = active ? "#ffd98a" : "rgba(170,200,235,.75)";
    ctx.fillText(lead, cx + Math.cos(a) * R * 1.18, cy + Math.sin(a) * R * 1.16);
  }
  // normal axis sector
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, R * .8, -30 * D2R, 90 * D2R);
  ctx.closePath();
  ctx.fillStyle = "rgba(102,227,165,.045)";
  ctx.fill();
  // vector
  const va = state.vectorAngle;
  const vx = cx + Math.cos(va * D2R) * R * .78;
  const vy = cy + Math.sin(va * D2R) * R * .78;
  drawArrow(ctx, cx, cy, vx, vy, "#5ee7ff", 2.2, 9);
  ctx.beginPath(); ctx.arc(vx, vy, 4, 0, Math.PI * 2); ctx.fillStyle = "#5ee7ff"; ctx.fill();
  // selected projection
  const sel = state.selectedLead;
  const selAngle = { I:0, II:60, III:120, aVR:-150, aVL:-30, aVF:90 }[sel];
  let projectionHtml = "";
  if (selAngle != null){
    const proj = Math.cos((selAngle - va) * D2R);
    const px = cx + Math.cos(selAngle * D2R) * proj * R * .78;
    const py = cy + Math.sin(selAngle * D2R) * proj * R * .78;
    ctx.beginPath(); ctx.moveTo(vx, vy); ctx.lineTo(px, py);
    ctx.strokeStyle = "rgba(255,200,87,.45)"; ctx.lineWidth = 1; ctx.setLineDash([3,4]); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fillStyle = "#ffc857"; ctx.fill();
    projectionHtml = '<span>' + sel + ' 投影 <b>' + (proj >= 0 ? "+" : "") + proj.toFixed(2) + '</b></span>';
  } else {
    projectionHtml = '<span>当前为横面导联 <b>' + sel + '</b> · V1–V6 看不同的水平面方向</span>';
  }
  // readout
  const type = vectorType(va);
  const readout = $("#vectorReadout");
  if (readout){
    readout.innerHTML =
      '<span>方向 <b>' + (Math.round(va) > 0 ? "+" : "") + Math.round(va) + '°</b></span>' +
      '<span>分类 <b style="color:' + type.color + '">' + type.label + '</b></span>' +
      projectionHtml;
  }
}

function drawArrow(ctx, x0, y0, x1, y1, color, width, head){
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1);
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.stroke();
  const a = Math.atan2(y1 - y0, x1 - x0);
  ctx.beginPath(); ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - head * Math.cos(a - .42), y1 - head * Math.sin(a - .42));
  ctx.lineTo(x1 - head * Math.cos(a + .42), y1 - head * Math.sin(a + .42));
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}

/* ============================================================
   NAVIGATION / DEBUG
   ============================================================ */

function bindNav(){
  $$(".quick-nav button").forEach(b => {
    b.addEventListener("click", () => scrollToSection(b.dataset.go));
  });
}

function scrollToSection(id){
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block:"start" });
}

function exposeDebug(){
  window.ECGLab = {
    conditions: CONDITIONS,
    profiles: BASE,
    setCondition: id => selectCondition(id, { scroll:false, rerender:false }),
    getSamples: (id, lead) => getSamples(CONDITION_BY_ID[id], lead, 10),
    calcAxis: id => calcAxis(CONDITION_BY_ID[id]),
    getState: () => state
  };
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
else init();

})();
