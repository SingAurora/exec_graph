package expression

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

// SeedPaperDemoReport 记录论文平台演示数据重建结果。
type SeedPaperDemoReport struct {
	PrimaryUser string
	Actions     int
	Expressions int
	Citations   int
	Problems    int
}

// SeedPaperDemo 明确以「乔」为主视角重建个人行动库、跨图复用、三层引文网络、多轮 AI 推理对话、精选表达与关注关系。
func SeedPaperDemo(ctx context.Context, db *gorm.DB) (SeedPaperDemoReport, error) {
	var report SeedPaperDemoReport
	err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var users []model.User
		if err := tx.Where("disabled_at IS NULL").Order("id ASC").Find(&users).Error; err != nil {
			return err
		}
		if len(users) < 2 {
			return fmt.Errorf("至少需要 2 个现有用户才能构建跨作者引文演示数据")
		}
		// 明确找到用户名为「乔」的账号作为主体验账号。
		var qiao model.User
		var others []model.User
		for _, u := range users {
			if u.Name == "乔" && qiao.UUID == "" {
				qiao = u
			} else {
				others = append(others, u)
			}
		}
		if qiao.UUID == "" {
			qiao = users[0]
			others = users[1:]
		}
		report.PrimaryUser = fmt.Sprintf("%s (%s)", qiao.Name, qiao.UUID)

		u0 := qiao.UUID
		u1 := others[0].UUID
		u2 := others[0].UUID
		if len(others) >= 2 {
			u2 = others[1].UUID
		}
		u3 := u2
		if len(others) >= 3 {
			u3 = others[2].UUID
		}

		// 优先选取「乔」拥有的图和公开活跃图，确保「乔」的图列表和发现页都饱满。
		var allGraphs []model.Graph
		if err := tx.Where("deleted_at IS NULL").Order("id ASC").Find(&allGraphs).Error; err != nil {
			return err
		}
		if len(allGraphs) < 2 {
			return fmt.Errorf("至少需要 2 张现有行动图才能演示行动跨图复用")
		}
		var qiaoGraphs, otherGraphs []model.Graph
		for _, g := range allGraphs {
			if g.OwnerUUID == u0 {
				qiaoGraphs = append(qiaoGraphs, g)
			} else {
				otherGraphs = append(otherGraphs, g)
			}
		}
		orderedGraphs := append(qiaoGraphs, otherGraphs...)
		g0 := orderedGraphs[0]
		g1 := orderedGraphs[1]
		g2 := orderedGraphs[1]
		if len(orderedGraphs) >= 3 {
			g2 = orderedGraphs[2]
		}

		// 给主图补齐清晰的期刊级表达规范提示词，方便体验三前提推理。
		promptByGraph := map[string]string{
			g0.UUID: "围绕真实下锅与厨房实测行动展开推演：1）明确关键变量（火候、时长、锅具或配比）；2）若引用他人表达须说明承接或质疑的具体边界；3）结论简洁可复现，禁止编造未实测的数据。",
			g1.UUID: "聚焦工作日高性价比实践：说明耗时、成本或可持续性边界，优先给出可立即照做的行动步骤。",
		}
		for gid, prompt := range promptByGraph {
			if err := tx.Model(&model.Graph{}).Where("uuid = ? AND TRIM(expression_prompt) = ''", gid).Update("expression_prompt", prompt).Error; err != nil {
				return err
			}
		}

		// 清理旧论文表和旧问题回答，避免脏引用。
		for _, tbl := range []any{
			&model.ExpressionGeneration{},
			&model.ExpressionMessage{},
			&model.ExpressionConversation{},
			&model.ExpressionCitation{},
			&model.ExpressionAction{},
			&model.Expression{},
			&model.PersonalActionImage{},
			&model.PersonalAction{},
			&model.ProblemAnswer{},
			&model.ProfileHighlight{},
			&model.Notification{},
		} {
			if err := tx.Where("1 = 1").Delete(tbl).Error; err != nil {
				return err
			}
		}

		now := timezone.InChina(time.Now())

		// 1. 个人行动库：共 10 条（其中 6 条属于「乔」，部分跨图复用）
		type actSpec struct {
			key, author, title, body string
			hoursAgo                 int
		}
		actSpecs := []actSpec{
			{"a1", u0, "大火快炒 vs 中小火慢熬番茄对比", "用同一批熟透番茄各 2 个做对照：\n- **A 组（大火 3 分钟直接加水）**：汤色偏淡、酸味发尖，番茄块和汤分离。\n- **B 组（少许盐 + 中小火煸炒 6 分钟出红油 + 分两次加开水）**：汤底挂勺浓稠、自然回甜且锅底无糊斑。", 96},
			{"a2", u0, "熟铁锅与不粘锅起沙效率实测", "同一灶眼中小火档位对比：\n- 熟铁锅升温快但 4 分钟后边缘开始焦化，必须高频翻炒；\n- 厚底不粘锅 6 分钟稳定出沙，容错率高，清洗仅需温水冲刷 20 秒。", 82},
			{"a3", u0, "工作日 15 分钟现煮早餐动线计时", "前一晚花 2 分钟把番茄划十字并备好葱花，早上流程实测：\n1. 烧水同时下番茄出沙（6 分 30 秒）；\n2. 细碱面下锅煮 2 分 40 秒；\n3. 关火焖 1 分钟出锅。\n总耗时 **13 分 40 秒**，洗锅 30 秒。", 68},
			{"a4", u0, "鸡蛋先炒盛出 vs 汤底直接打荷包蛋对比", "对比两种加蛋方式：先炒散盛出再回锅，鸡蛋吸满红汤但多洗一个碗且多用 10ml 油；汤滚转微火直接卧蛋加盖焖 3 分钟，蛋白嫩滑且少油省事。", 52},
			{"a5", u0, "连续 5 天工作日做饭精力与洗碗成本记录", "记录周一到周五下班后做饭状态：凡是步骤超过 3 个锅具的菜，周三以后就会放弃改点外卖；控制在「单锅 + 15 分钟内 + 少油烟」后，五天全部按计划完成。", 30},
			{"a6", u0, "清晨 8 分钟动态热身前后心率对比", "连续两次 5 公里晨跑（配速 5:40，气温 11℃）：直接开跑前 2 公里心率冲到 162 且呼吸发紧；先做 8 分钟高抬腿与关节动态热身后，前 2 公里心率稳在 146。", 12},
			{"a7", u1, "番茄去皮与不去皮 3 人盲测记录", "邀请 3 位同事盲测：开水烫 20 秒去皮后入口完全无皮渣、挂汤感最好；带皮切 3mm 极细丁在盲测中 2 人未察觉差异，可省去烧水烫皮的 2 分钟。", 90},
			{"a8", u1, "便当青菜焯水过油锁色对照", "上海青沸水加盐和 3 滴油焯 40 秒立刻过凉沥干，次日微波高火 90 秒保持翠绿脆爽；直接生炒装盒次日发黄出水严重。", 44},
			{"a9", u2, "一周单人食材损耗与预算盘点", "把周采购清单收束为「2 种耐放根茎（番茄/土豆）+ 1 种绿叶菜 + 鸡蛋/面条」后，周食材损耗率从 28% 降至 6%，单餐平均成本 9.2 元。", 64},
			{"a10", u3, "不同面条筋度与吸汤速度测试", "测试手擀面、细碱面、挂面三种面条：挂面最易坨且糊汤；细碱面耐煮不易断，但需要汤底偏浓才挂味；手擀面吸汤最好但煮制多耗时 3 分钟。", 38},
		}
		actID := map[string]string{}
		for _, sp := range actSpecs {
			uid := id.Demo("paper-action", sp.key)
			actID[sp.key] = uid
			ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			if err := tx.Create(&model.PersonalAction{
				UUID:       uid,
				AuthorUUID: sp.author,
				Title:      sp.title,
				Markdown:   sp.body,
				Version:    1,
				CreatedAt:  ts,
				UpdatedAt:  ts,
			}).Error; err != nil {
				return err
			}
			report.Actions++
		}

		// 2. 图下表达（10 篇，形成清晰的三层引文 DAG + 跨图复用行动 + 多轮 AI 推理对话）
		type chatTurn struct {
			user, ai string
		}
		type exprSpec struct {
			key, graphUUID, author, title, markdown string
			actions                                 []string
			cites                                   []app.CitationInput
			turns                                   []chatTurn
			hoursAgo                                int
		}
		exprKeys := []string{"e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9"}
		exprID := map[string]string{}
		for _, k := range exprKeys {
			exprID[k] = id.Demo("paper-expr", k)
		}

		exprSpecs := []exprSpec{
			// ── 第一张图 g0：5 篇表达，形成 3 层彩色引文网络（认可/质疑/反对全覆盖！）──
			{
				key:       "e1",
				graphUUID: g0.UUID,
				author:    u1,
				title:     "去皮或切极细丁，是番茄面顺滑口感的第一道门槛",
				markdown:  "盲测对比表明，影响番茄面入口顺滑度的首要变量是番茄皮残留。开水烫 20 秒去皮能彻底消除皮渣感，让汤汁更易挂面；若受限于时间，将带皮番茄切至 3mm 极细丁在盲测中接近去皮体验，是兼顾效率的折中解。",
				actions:   []string{actID["a7"]},
				turns: []chatTurn{
					{"结合我的 3 人盲测记录，论证番茄去皮对顺滑度的作用。", "已基于你的 3 人盲测结果起草初稿，突出开水烫 20 秒去皮的顺滑优势。"},
					{"把带皮切 3mm 极细丁的时间折中方案也补进结论里，避免读者觉得必须去皮。", "已补充 3mm 极细丁折中边界，清晰交代 2 分钟时间成本。"},
				},
				hoursAgo: 88,
			},
			{
				key:       "e2",
				graphUUID: g0.UUID,
				author:    u0, // 乔
				title:     "决定汤底浓稠且不糊锅的关键：中小火 6 分钟出沙与分次加开水",
				markdown:  "在承接前人「去皮决定顺滑度」的基础上，对照实验表明决定**浓稠度与防糊锅**的主导变量在于火候、锅具与加水节奏：\n\n1. **加盐中小火煸炒 6 分钟出红油**，再分两次注入开水，汤底挂勺度明显高于大火 3 分钟直冲；\n2. **选用厚底不粘锅**可将边缘焦糊风险降至最低，同时保留 20 秒快速清洗优势。",
				actions:   []string{actID["a1"], actID["a2"]},
				cites: []app.CitationInput{
					{SourceExpressionUUID: exprID["e1"], Stance: "adopt", Opinion: "认可去皮解决顺滑度，但浓稠不糊锅取决于出沙火候和分次加开水"},
				},
				turns: []chatTurn{
					{"引用去皮那篇表达表示认可，再结合我大火/中小火和铁锅/不粘锅两次实测，论证浓稠不糊锅的核心变量。", "已将你的两次对照实验与去皮前提衔接，区分了「顺滑度」与「浓稠防糊」两个维度。"},
					{"把结论收成两条可照做的要点，并明确写出 6 分钟和厚底不粘锅两个变量。", "已精炼为两条结构化要点，严格对齐你的实测参数。"},
				},
				hoursAgo: 76,
			},
			{
				key:       "e3",
				graphUUID: g0.UUID,
				author:    u2,
				title:     "工作日高频复用场景下，单顿精细熬汤不如先锁定低损耗食材结构",
				markdown:  "针对强调 6 分钟慢炒出沙的浓汤做法，放入连续五天的工作日场景会产生明显的备菜与损耗压力。基于一周盘点数据，先将采购锁定为「2 种耐放根茎 + 1 种叶菜 + 蛋面」，损耗率可从 28% 压低至 6%，单餐成本降至 9.2 元，比追求单顿口感上限更利于长期坚持。",
				actions:   []string{actID["a9"]},
				cites: []app.CitationInput{
					{SourceExpressionUUID: exprID["e2"], Stance: "doubt", Opinion: "质疑 6 分钟慢炒在连续工作日的可持续性，需先控损耗与采购结构"},
				},
				turns: []chatTurn{
					{"对乔那篇 6 分钟慢炒方案提出工作日可持续性的质疑，结合我的一周盘点数据写出观点。", "已基于你的 28%→6% 损耗数据构建质疑逻辑，聚焦单顿上限与周循环可持续性的权衡。"},
				},
				hoursAgo: 58,
			},
			{
				key:       "e4",
				graphUUID: g0.UUID,
				author:    u3,
				title:     "面条选型决定浓汤能否真正挂味：细碱面优于挂面但依赖高浓度汤底",
				markdown:  "光有浓稠红汤还不够，面条材质直接决定最终风味承载效率。三种面条实测表明：普通挂面易坨糊汤；手擀面吸汤最佳但多耗 3 分钟煮制；**细碱面**耐煮不断，恰好与前人提出的中小火高浓度汤底形成互补。",
				actions:   []string{actID["a10"]},
				cites: []app.CitationInput{
					{SourceExpressionUUID: exprID["e2"], Stance: "adopt", Opinion: "细碱面不易坨但吃汤弱，正好需要这篇浓汤出沙方案来补足挂味"},
				},
				turns: []chatTurn{
					{"引用乔的浓汤出沙结论，用我的三种面条测试补齐选面这一环。", "已衔接浓汤前提并对比三种面条的挂味与耗时权衡。"},
				},
				hoursAgo: 34,
			},
			{
				key:       "e5",
				graphUUID: g0.UUID,
				author:    u0, // 乔（第 3 层引文！同时引用 e3 反对 + e4 认可）
				title:     "浓汤与工作日可持续并不冲突：单锅卧蛋 + 晚间 2 分钟预处理即可 15 分钟闭环",
				markdown:  "针对「慢炒浓汤在工作日难以坚持」的质疑，结合连续 5 天实录、单锅卧蛋测试与 15 分钟晨间计时可以证明：**真正让人放弃的不是 6 分钟出沙，而是多锅具清洗和临场切配。**\n\n通过「前一晚 2 分钟划刀备菜 + 不粘锅直接出沙 + 汤滚卧蛋 + 细碱面」，全程实测 **13 分 40 秒**、单锅清洗 30 秒，既保住了高浓度汤底和细碱面挂味，又能连续五天零中断执行。",
				actions:   []string{actID["a3"], actID["a4"], actID["a5"]},
				cites: []app.CitationInput{
					{SourceExpressionUUID: exprID["e3"], Stance: "reject", Opinion: "反驳「慢炒不可持续」的归因：瓶颈在多锅具洗碗而非 6 分钟出沙"},
					{SourceExpressionUUID: exprID["e4"], Stance: "adopt", Opinion: "采纳细碱面选型，配合高浓度汤底兼顾速度与口感"},
				},
				turns: []chatTurn{
					{"我想反驳把放弃归因于 6 分钟出沙的观点，同时采纳细碱面选型，用我 15 分钟计时、卧蛋对比和 5 天精力记录三份行动来论证。", "已对照你的三份行动记录梳理反驳链条：核心瓶颈是「锅具数量与洗碗摩擦」而非出沙耗时，并把细碱面自然并入 13 分 40 秒动线。"},
					{"把核心论断放第一段加粗，让读者一眼看到反驳的焦点。", "已将核心归因判断前置并加粗，保持全文数据均来自你的三份实录。"},
				},
				hoursAgo: 16,
			},

			// ── 第二张图 g1：3 篇表达（跨图复用乔的 a2、a3、a5 行动！）──
			{
				key:       "e6",
				graphUUID: g1.UUID,
				author:    u0, // 乔（跨图复用 a2、a3、a5！）
				title:     "工作日坚持自己做饭的底线公式：单锅、15 分钟内、清洗低于 1 分钟",
				markdown:  "复盘连续五天晚间做饭记录、不粘锅清洗实测与 13 分 40 秒动线计时，能够长期坚持的日常做饭系统必须同时满足三条硬约束：\n\n- **单锅完成**（拒绝炒蛋再换锅的额外摩擦）；\n- **总时长 ≤ 15 分钟**（靠前一晚 2 分钟静态预处理压缩临场决策）；\n- **洗锅 ≤ 1 分钟**（厚底不粘锅 + 低油卧蛋）。",
				actions:   []string{actID["a2"], actID["a3"], actID["a5"]}, // 跨图复用！
				turns: []chatTurn{
					{"复用我在另一张图也用过的不粘锅测试、15 分钟计时和 5 天精力记录，提炼成工作日做饭的通用底线公式。", "已跨图整合你的三份个人行动记录，把具体做面经验抽象成「单锅 / 15 分钟 / 清洗 1 分钟」三条可迁移约束。"},
				},
				hoursAgo: 26,
			},
			{
				key:       "e7",
				graphUUID: g1.UUID,
				author:    u1,
				title:     "若改走次日带饭路线，焯水滴油过凉是保住绿叶菜体验的关键一步",
				markdown:  "在「单锅 15 分钟现煮」之外，面向无法现煮的午间带饭场景，绿叶菜复热发黄出水是最大劝退点。实测显示：沸水加盐和 3 滴食用油焯 40 秒后立刻过凉沥干装盒，次日高火 90 秒仍可维持翠绿脆感，可作为现煮底线公式的午间补位方案。",
				actions:   []string{actID["a8"]},
				cites: []app.CitationInput{
					{SourceExpressionUUID: exprID["e6"], Stance: "adopt", Opinion: "认可现煮底线公式，为午间带饭场景补充青菜复热锁色方案"},
				},
				turns: []chatTurn{
					{"承接乔的现煮底线公式，用我的青菜焯水过油实验补充次日带饭方案。", "已作为午间带饭补位方案与现煮公式衔接，完整保留 40 秒与 90 秒复热参数。"},
				},
				hoursAgo: 14,
			},
			{
				key:       "e9",
				graphUUID: g1.UUID,
				author:    u2,
				title:     "单锅 15 分钟现煮仍放大晚间决策疲劳，不如周末集中分装半成品",
				markdown:  "针对「单锅 15 分钟内即可坚持工作日做饭」的公式，连续周采购盘点显示真正消耗精力的是每天下班后的现做决策与反复清洗。将食材按周收束为固定组合并提前分装，损耗率从 28% 降至 6%，单餐 9.2 元，比天天现煮更能抵御周三后的疲惫。",
				actions:   []string{actID["a9"]},
				cites: []app.CitationInput{
					{SourceExpressionUUID: exprID["e6"], Stance: "reject", Opinion: "反对把坚持做饭归结为单锅 15 分钟：真正摩擦在每天现做决策与食材损耗，应改用周末集中分装"},
				},
				turns: []chatTurn{
					{"结合我的一周食材损耗盘点，反驳乔的 15 分钟现煮公式，提出周末分装方案。", "已基于你的 28%→6% 损耗与 9.2 元单餐数据展开反驳，聚焦决策疲劳与周度成本。"},
				},
				hoursAgo: 10,
			},
			{
				key:       "e8",
				graphUUID: g2.UUID,
				author:    u0, // 乔
				title:     "低温晨跑把动态热身拉长到 8 分钟，前 2 公里心率可低 15 bpm",
				markdown:  "在 11℃ 气温、5:40 配速的两次对照晨跑中，省略热身直接起步导致前 2 公里心率飙升至 162 且呼吸发紧；将关节与高抬腿动态热身拉长至 8 分钟后，同配速下前 2 公里心率稳定在 146。低温环境下应把热身视作正式训练的必要前置。",
				actions:   []string{actID["a6"]},
				turns: []chatTurn{
					{"整理我的晨跑热身前后心率对照实测，给出一条清晰的低温晨跑建议。", "已基于你的 11℃ / 5:40 配速对照数据提炼结论，突出 162 → 146 bpm 的实测差异。"},
				},
				hoursAgo: 8,
			},
		}

		for _, sp := range exprSpecs {
			uid := exprID[sp.key]
			convID := id.Demo("paper-conv", sp.key)
			ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			nextSeq := uint32(len(sp.turns)*2 + 1)
			if err := tx.Create(&model.ExpressionConversation{
				UUID:                convID,
				GraphUUID:           sp.graphUUID,
				OwnerUUID:           sp.author,
				ExpressionUUID:      &uid,
				NextMessageSequence: nextSeq,
				Version:             1,
				CreatedAt:           ts,
				UpdatedAt:           ts,
			}).Error; err != nil {
				return err
			}
			uAuthor := sp.author
			var lastAIMsgID string
			for idx, turn := range sp.turns {
				uSeq := uint32(idx*2 + 1)
				aSeq := uint32(idx*2 + 2)
				uMsgID := id.Demo("paper-msg-u", fmt.Sprintf("%s-%d", sp.key, idx))
				aMsgID := id.Demo("paper-msg-a", fmt.Sprintf("%s-%d", sp.key, idx))
				lastAIMsgID = aMsgID
				tMsg := ts.Add(time.Duration(idx*10) * time.Second)
				if err := tx.Create(&model.ExpressionMessage{
					UUID:             uMsgID,
					ConversationUUID: convID,
					SequenceNumber:   uSeq,
					Speaker:          "user",
					AuthorUUID:       &uAuthor,
					Body:             turn.user,
					ConfirmedAt:      &ts,
					CreatedAt:        tMsg,
				}).Error; err != nil {
					return err
				}
				if err := tx.Create(&model.ExpressionMessage{
					UUID:             aMsgID,
					ConversationUUID: convID,
					SequenceNumber:   aSeq,
					Speaker:          "ai",
					Body:             turn.ai,
					ConfirmedAt:      &ts,
					CreatedAt:        tMsg.Add(3 * time.Second),
				}).Error; err != nil {
					return err
				}
			}
			actJSON, _ := json.Marshal(sp.actions)
			citeJSON, _ := json.Marshal(sp.cites)
			if err := tx.Create(&model.ExpressionGeneration{
				UUID:                 id.Demo("paper-gen", sp.key),
				ConversationUUID:     convID,
				GraphUUID:            sp.graphUUID,
				ExpressionUUID:       &uid,
				RequestedByUUID:      sp.author,
				RequestKey:           id.Demo("paper-req", sp.key),
				Status:               "succeeded",
				InputThroughSequence: nextSeq - 2,
				OutputMessageUUID:    &lastAIMsgID,
				PromptSnapshot:       "围绕真实行动依据和引用的他人表达展开严谨推演，给出清晰可核验的结论。",
				ActionUUIDsJSON:      string(actJSON),
				CitationsJSON:        string(citeJSON),
				Model:                "deepseek-reasoner",
				GeneratedTitle:       sp.title,
				GeneratedMarkdown:    sp.markdown,
				CreatedAt:            ts,
				CompletedAt:          &ts,
				ConfirmedAt:          &ts,
			}).Error; err != nil {
				return err
			}
			if err := tx.Create(&model.Expression{
				UUID:             uid,
				GraphUUID:        sp.graphUUID,
				AuthorUUID:       sp.author,
				Title:            sp.title,
				Markdown:         sp.markdown,
				Model:            "deepseek-reasoner",
				ConversationUUID: &convID,
				Version:          1,
				CreatedAt:        ts,
				UpdatedAt:        ts,
			}).Error; err != nil {
				return err
			}
			report.Expressions++
			for idx, aid := range sp.actions {
				if err := tx.Create(&model.ExpressionAction{
					ExpressionUUID: uid,
					ActionUUID:     aid,
					SortOrder:      uint16(idx + 1),
					CreatedAt:      ts,
				}).Error; err != nil {
					return err
				}
			}
			for _, cite := range sp.cites {
				if err := tx.Create(&model.ExpressionCitation{
					UUID:                 id.Demo("paper-cite", sp.key+"->"+cite.SourceExpressionUUID),
					GraphUUID:            sp.graphUUID,
					SourceExpressionUUID: cite.SourceExpressionUUID,
					TargetExpressionUUID: uid,
					Stance:               cite.Stance,
					Opinion:              cite.Opinion,
					CreatedAt:            ts,
				}).Error; err != nil {
					return err
				}
				report.Citations++
			}
		}

		// 3. 问题与 3 代演进最佳回答（挂接在 g0 下，由「乔」发起并关注）
		var prob model.GraphProblem
		if err := tx.Where("graph_uuid = ?", g0.UUID).Order("id ASC").First(&prob).Error; err != nil {
			prob = model.GraphProblem{
				UUID:           id.Demo("paper-prob", "p1"),
				GraphUUID:      g0.UUID,
				AuthorUUID:     u0,
				Title:          "如何把番茄面的汤底熬浓、不糊锅，且工作日能长期坚持？",
				RuleText:       "请结合真实下锅或连续工作日复盘记录，说明火候、锅具、备菜动线等具体变量对结果的影响。",
				Version:        1,
				LastActivityAt: now,
				CreatedAt:      now.Add(-92 * time.Hour),
				UpdatedAt:      now,
			}
			if err := tx.Create(&prob).Error; err != nil {
				return err
			}
		}
		ans1ID := id.Demo("paper-ans", "ans1")
		ans2ID := id.Demo("paper-ans", "ans2")
		ans3ID := id.Demo("paper-ans", "ans3")
		answers := []model.ProblemAnswer{
			{
				UUID:                    ans1ID,
				ProblemUUID:             prob.UUID,
				GraphUUID:               g0.UUID,
				NodeUUID:                exprID["e1"],
				AuthorUUID:              u1,
				ExpressionSnapshot:      exprSpecs[0].markdown,
				ReviewStatus:            "accepted",
				ReviewSummary:           "以 3 人盲测给出顺滑度改进方案，确立为第 1 代最佳回答。",
				ReviewReasoningMarkdown: "1. 规则校验：具备真实盲测行动与 20 秒烫皮参数，合规。\n2. 评优结论：首条合规回答，自动成为第 1 代最佳。",
				ReviewModel:             "deepseek-reasoner",
				BestGeneration:          1,
				CreatedAt:               now.Add(-87 * time.Hour),
			},
			{
				UUID:                    ans2ID,
				ProblemUUID:             prob.UUID,
				GraphUUID:               g0.UUID,
				NodeUUID:                exprID["e2"],
				AuthorUUID:              u0,
				ExpressionSnapshot:      exprSpecs[1].markdown,
				ReviewStatus:            "accepted",
				ReviewSummary:           "补齐中小火 6 分钟出沙与厚底不粘锅防糊核心变量，晋升第 2 代最佳。",
				ReviewReasoningMarkdown: "1. 规则校验：附带火候对照与锅具对照两条个人行动依据。\n2. 对比第 1 代最佳：在认可顺滑度前提上，直接解决浓稠度与糊锅两大核心痛点，晋升第 2 代最佳。",
				ReviewModel:             "deepseek-reasoner",
				ComparedBestAnswerUUID:  &ans1ID,
				BestGeneration:          2,
				CreatedAt:               now.Add(-75 * time.Hour),
			},
			{
				UUID:                    ans3ID,
				ProblemUUID:             prob.UUID,
				GraphUUID:               g0.UUID,
				NodeUUID:                exprID["e5"],
				AuthorUUID:              u0,
				ExpressionSnapshot:      exprSpecs[4].markdown,
				ReviewStatus:            "accepted",
				ReviewSummary:           "正面回应工作日可持续性质疑，给出 13 分 40 秒单锅闭环，晋升第 3 代最佳。",
				ReviewReasoningMarkdown: "1. 规则校验：由 3 份连续实测行动支撑，完整涵盖火候、选面与工作日洗碗动线。\n2. 对比第 2 代最佳：不仅保住浓汤与不糊锅，还彻底打通连续 5 天工作日可持续闭环，晋升第 3 代最佳。",
				ReviewModel:             "deepseek-reasoner",
				ComparedBestAnswerUUID:  &ans2ID,
				BestGeneration:          3,
				CreatedAt:               now.Add(-15 * time.Hour),
			},
		}
		for _, ans := range answers {
			if err := tx.Create(&ans).Error; err != nil {
				return err
			}
		}
		bestID := ans3ID
		bestExpr := exprID["e5"]
		if err := tx.Model(&model.GraphProblem{}).Where("uuid = ?", prob.UUID).Updates(map[string]any{
			"best_answer_uuid": bestID,
			"best_node_uuid":   bestExpr,
			"best_generation":  3,
			"answer_count":     3,
			"last_activity_at": now.Add(-15 * time.Hour),
		}).Error; err != nil {
			return err
		}

		// 第二个演示问题（挂接在 g1 下，同样由「乔」关注，关联 e6/e7/e9）
		var prob2 model.GraphProblem
		if err := tx.Where("graph_uuid = ?", g1.UUID).Order("id ASC").First(&prob2).Error; err != nil {
			prob2 = model.GraphProblem{
				UUID:           id.Demo("paper-prob", "p2"),
				GraphUUID:      g1.UUID,
				AuthorUUID:     u1,
				Title:          "工作日如何兼顾做饭效率、洗碗成本与次日带饭体验？",
				RuleText:       "请基于真实工作日连续记录或带饭复热测试，给出可长期坚持的耗时、损耗与清洗边界。",
				Version:        1,
				LastActivityAt: now.Add(-10 * time.Hour),
				CreatedAt:      now.Add(-36 * time.Hour),
				UpdatedAt:      now.Add(-10 * time.Hour),
			}
			if err := tx.Create(&prob2).Error; err != nil {
				return err
			}
		}
		ans4ID := id.Demo("paper-ans", "ans4")
		ans5ID := id.Demo("paper-ans", "ans5")
		ans6ID := id.Demo("paper-ans", "ans6")
		answers2 := []model.ProblemAnswer{
			{
				UUID:                    ans4ID,
				ProblemUUID:             prob2.UUID,
				GraphUUID:               g1.UUID,
				NodeUUID:                exprID["e6"],
				AuthorUUID:              u0,
				ExpressionSnapshot:      exprSpecs[5].markdown,
				ReviewStatus:            "accepted",
				ReviewSummary:           "以单锅、15 分钟与清洗 1 分钟三条硬约束确立第 1 代最佳回答。",
				ReviewReasoningMarkdown: "1. 规则校验：具备 5 天晚间实录、清洗实测与动线计时，合规。\n2. 评优结论：首条合规回答，成为第 1 代最佳。",
				ReviewModel:             "deepseek-reasoner",
				BestGeneration:          1,
				CreatedAt:               now.Add(-25 * time.Hour),
			},
			{
				UUID:                    ans5ID,
				ProblemUUID:             prob2.UUID,
				GraphUUID:               g1.UUID,
				NodeUUID:                exprID["e7"],
				AuthorUUID:              u1,
				ExpressionSnapshot:      exprSpecs[6].markdown,
				ReviewStatus:            "accepted",
				ReviewSummary:           "在现煮公式外补齐次日带饭青菜锁色方案，晋升第 2 代最佳。",
				ReviewReasoningMarkdown: "1. 规则校验：包含 40 秒焯水滴油与 90 秒微波复热对照，合规。\n2. 对比第 1 代最佳：补足了午间带饭场景短板，晋升第 2 代最佳。",
				ReviewModel:             "deepseek-reasoner",
				ComparedBestAnswerUUID:  &ans4ID,
				BestGeneration:          2,
				CreatedAt:               now.Add(-13 * time.Hour),
			},
			{
				UUID:                    ans6ID,
				ProblemUUID:             prob2.UUID,
				GraphUUID:               g1.UUID,
				NodeUUID:                exprID["e9"],
				AuthorUUID:              u2,
				ExpressionSnapshot:      exprSpecs[7].markdown,
				ReviewStatus:            "accepted",
				ReviewSummary:           "提出周末集中分装替代每日现煮的反对视角，作为有效探索记录保留。",
				ReviewReasoningMarkdown: "1. 规则校验：附带一周采购损耗与单餐成本数据，合规。\n2. 对比第 2 代最佳：对单人周损耗控制突出，但未覆盖绿叶菜复热口感，暂未超越第 2 代最佳。",
				ReviewModel:             "deepseek-reasoner",
				ComparedBestAnswerUUID:  &ans5ID,
				BestGeneration:          0,
				CreatedAt:               now.Add(-9 * time.Hour),
			},
		}
		for _, ans := range answers2 {
			if err := tx.Create(&ans).Error; err != nil {
				return err
			}
		}
		best2ID := ans5ID
		best2Expr := exprID["e7"]
		if err := tx.Model(&model.GraphProblem{}).Where("uuid = ?", prob2.UUID).Updates(map[string]any{
			"best_answer_uuid": best2ID,
			"best_node_uuid":   best2Expr,
			"best_generation":  2,
			"answer_count":     3,
			"last_activity_at": now.Add(-9 * time.Hour),
		}).Error; err != nil {
			return err
		}
		report.Problems = 2

		// 4. 给「乔」设置 3 条精选表达（跨 2 张图）
		for i, eid := range []string{exprID["e5"], exprID["e2"], exprID["e6"]} {
			if err := tx.Create(&model.ProfileHighlight{
				UserUUID:  u0,
				NodeUUID:  eid,
				Position:  uint8(i + 1),
				CreatedAt: now,
			}).Error; err != nil {
				return err
			}
		}

		// 5. 确保「乔」关注其他几位演示作者、前两张图与演示问题，让关注页 5 个 Tab 都有内容
		for _, targetUser := range []string{u1, u2, u3} {
			if targetUser == u0 {
				continue
			}
			var cnt int64
			tx.Model(&model.UserFollow{}).Where("follower_uuid = ? AND followed_user_uuid = ?", u0, targetUser).Count(&cnt)
			if cnt == 0 {
				_ = tx.Create(&model.UserFollow{FollowerUUID: u0, FollowedUserUUID: targetUser, CreatedAt: now}).Error
			}
		}
		for _, gid := range []string{g0.UUID, g1.UUID} {
			var cnt int64
			tx.Model(&model.GraphFollow{}).Where("user_uuid = ? AND graph_uuid = ?", u0, gid).Count(&cnt)
			if cnt == 0 {
				_ = tx.Create(&model.GraphFollow{UserUUID: u0, GraphUUID: gid, CreatedAt: now}).Error
			}
		}
		for _, pid := range []string{prob.UUID, prob2.UUID} {
			var probFollowCnt int64
			tx.Model(&model.ProblemFollow{}).Where("user_uuid = ? AND problem_uuid = ?", u0, pid).Count(&probFollowCnt)
			if probFollowCnt == 0 {
				_ = tx.Create(&model.ProblemFollow{UserUUID: u0, ProblemUUID: pid, CreatedAt: now}).Error
			}
		}

		// 6. 为「乔」生成关注页全量未读通知：
		//    - 表达通知（problem_answer_accepted）严格仅针对已关注问题下通过评审的 6 篇表达
		//    - 引用通知（citation_created）覆盖他人引用乔或所关注作者发出的 4 条引用
		problemByExprKey := map[string]string{
			"e1": prob.UUID,
			"e2": prob.UUID,
			"e5": prob.UUID,
			"e6": prob2.UUID,
			"e7": prob2.UUID,
			"e9": prob2.UUID,
		}
		for _, sp := range exprSpecs {
			nodeID := exprID[sp.key]
			ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			if pid, ok := problemByExprKey[sp.key]; ok {
				probID := pid
				if err := tx.Create(&model.Notification{
					UUID:          id.Demo("paper-notif-expr", sp.key),
					RecipientUUID: u0,
					ActorUUID:     sp.author,
					Type:          "problem_answer_accepted",
					GraphUUID:     sp.graphUUID,
					NodeUUID:      &nodeID,
					ProblemUUID:   &probID,
					Title:         excerpt(sp.title, 100),
					Excerpt:       excerpt(sp.markdown, 180),
					DedupeKey:     fmt.Sprintf("paper-demo:expr:%s", sp.key),
					CreatedAt:     ts,
				}).Error; err != nil {
					return err
				}
			}
			for _, cite := range sp.cites {
				if sp.author == u0 {
					continue
				}
				srcID := cite.SourceExpressionUUID
				if err := tx.Create(&model.Notification{
					UUID:           id.Demo("paper-notif-cite", sp.key+"->"+srcID),
					RecipientUUID:  u0,
					ActorUUID:      sp.author,
					Type:           "citation_created",
					GraphUUID:      sp.graphUUID,
					NodeUUID:       &nodeID,
					SourceNodeUUID: &srcID,
					Title:          excerpt(sp.title, 100),
					Excerpt:        excerpt(cite.Opinion, 180),
					DedupeKey:      fmt.Sprintf("paper-demo:cite:%s:%s", sp.key, srcID),
					CreatedAt:      ts.Add(2 * time.Minute),
				}).Error; err != nil {
					return err
				}
			}
		}

		return nil
	})
	return report, err
}
