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
	Actions     int
	Expressions int
	Citations   int
	Problems    int
}

// SeedPaperDemo 清空旧论文演示记录并基于现有演示用户与图，重建个人行动库、跨图复用、同图引文、AI 推理对话和问题回答。
func SeedPaperDemo(ctx context.Context, db *gorm.DB) (SeedPaperDemoReport, error) {
	var report SeedPaperDemoReport
	err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var users []model.User
		if err := tx.Where("disabled_at IS NULL").Order("id ASC").Limit(4).Find(&users).Error; err != nil {
			return err
		}
		if len(users) < 2 {
			return fmt.Errorf("至少需要 2 个现有用户才能构建跨作者引文演示数据")
		}
		var graphs []model.Graph
		if err := tx.Where("deleted_at IS NULL").Order("id ASC").Limit(3).Find(&graphs).Error; err != nil {
			return err
		}
		if len(graphs) < 2 {
			return fmt.Errorf("至少需要 2 张现有行动图才能演示行动跨图复用")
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
		} {
			if err := tx.Where("1 = 1").Delete(tbl).Error; err != nil {
				return err
			}
		}

		u0, u1 := users[0].UUID, users[1].UUID
		u2 := u1
		if len(users) >= 3 {
			u2 = users[2].UUID
		}
		g0, g1 := graphs[0], graphs[1]
		now := timezone.InChina(time.Now())

		// 1. 个人行动库（独立于图，部分行动会被 g0 和 g1 同时引用）
		type actSpec struct {
			key, author, title, body string
			hoursAgo                 int
		}
		actSpecs := []actSpec{
			{"a1", u0, "大火快炒 vs 中小火慢熬番茄对比", "用同一批熟透番茄做对照：大火 3 分钟直接加水汤色发白；中小火加少许盐煸炒 6 分钟出红油后分两次加开水，汤底浓稠且不糊锅。", 72},
			{"a2", u0, "工作日 15 分钟备餐计时实录", "提前一晚把番茄十字划刀备好、面条选细碱面；早起从开火到出锅共 13 分 40 秒，洗锅只需冲水 30 秒。", 60},
			{"a3", u0, "铁锅与不粘锅起沙效率测试", "熟铁锅导热快但边缘易焦，需全程中小火勤翻；不粘锅容错高，6 分钟稳定出沙且几乎无锅底焦斑。", 48},
			{"a4", u1, "番茄去皮与不去皮口感盲测", "邀请 3 位朋友盲测：开水烫 20 秒去皮后汤底顺滑无皮渣，但多了 2 分钟前处理时间；带皮切极细丁接近去皮效果。", 54},
			{"a5", u1, "复热便当蔬菜变色对照实验", "焯水时滴 3 滴食用油并过凉水沥干，次日微波高火 90 秒青菜保持翠绿；直接生炒装盒次日发黄出水。", 36},
			{"a6", u2, "极简周预算与食材损耗盘点", "把每顿主菜固定为 2 种耐放根茎 + 1 种当季叶菜后，一周食材损耗从 28% 降到 6%，人均单餐成本下降 4.5 元。", 24},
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

		// 2. 图下表达（含三前提 + 固定 AI 推理对话）
		type exprSpec struct {
			key, graphUUID, author, title, markdown string
			actions                                 []string
			cites                                   []app.CitationInput
			userPrompt, aiReply                     string
			hoursAgo                                int
		}
		exprID := map[string]string{
			"e1": id.Demo("paper-expr", "e1"),
			"e2": id.Demo("paper-expr", "e2"),
			"e3": id.Demo("paper-expr", "e3"),
			"e4": id.Demo("paper-expr", "e4"),
			"e5": id.Demo("paper-expr", "e5"),
		}
		exprSpecs := []exprSpec{
			{
				key:        "e1",
				graphUUID:  g0.UUID,
				author:     u1,
				title:      "先去皮再切丁，是番茄面汤底顺滑的基础门槛",
				markdown:   "盲测对比表明，影响番茄面入口顺滑度的首要变量是番茄皮残留。开水烫 20 秒去皮虽然增加约 2 分钟备菜时间，但能彻底消除皮渣感，让汤汁更易挂面；若追求极速，也可将带皮番茄切至极细丁作为折中方案。",
				actions:    []string{actID["a4"]},
				userPrompt: "结合我的盲测记录，总结去皮对番茄面顺滑度的作用，同时给出时间紧张时的替代方案。",
				aiReply:    "已依据你的盲测行动记录整理出核心结论，保留了 2 分钟成本与切细丁折中边界，未引入额外未验证假设。",
				hoursAgo:   50,
			},
			{
				key:        "e2",
				graphUUID:  g0.UUID,
				author:     u0,
				title:      "比去皮更决定浓度的变量：中小火出沙与分次加开水",
				markdown:   "在前人指出去皮决定顺滑度的基础上，实测对照显示决定「汤底是否浓稠而不糊锅」的核心变量是火候与加水节奏：加少许盐中小火煸炒 6 分钟出红油后分两次加开水，能显著提升浓稠度；同时选用不粘锅可大幅降低边缘焦糊风险。",
				actions:    []string{actID["a1"], actID["a3"]},
				cites:      []app.CitationInput{{SourceExpressionUUID: exprID["e1"], Stance: "adopt", Opinion: "认可去皮对顺滑度的价值，但浓度关键在出沙和加水节奏"}},
				userPrompt: "认可去皮的作用，但用我大火/中小火和铁锅/不粘锅两次实测，论证浓度和不糊锅的核心变量在出沙与分次加开水。",
				aiReply:    "已将你的两次实测行动与所引用的去皮观点对齐，明确区分了「顺滑度」与「浓稠不糊锅」两个维度的主导变量。",
				hoursAgo:   40,
			},
			{
				key:        "e3",
				graphUUID:  g0.UUID,
				author:     u2,
				title:      "在工作日成本约束下，应优先固定底料结构而非单次炫技",
				markdown:   "针对追求极致汤底浓度的做法，如果放到连续五天的工作日场景，备菜与食材损耗会迅速放大隐性成本。基于一周盘点数据，固定 2 种耐放根茎搭配 1 种叶菜的结构可将损耗压到 6%，比单顿精细熬汤更易长期坚持。",
				actions:    []string{actID["a6"]},
				cites:      []app.CitationInput{{SourceExpressionUUID: exprID["e2"], Stance: "doubt", Opinion: "6 分钟慢炒在工作日连续执行时容易因耗时放弃"}},
				userPrompt: "对慢炒浓汤方案提出工作日可持续性的质疑，结合我的一周损耗盘点给出结构化备菜建议。",
				aiReply:    "已基于你的损耗盘点数据提出场景边界质疑，聚焦「单顿上限」与「工作日可持续性」的权衡。",
				hoursAgo:   20,
			},
			{
				key:        "e4",
				graphUUID:  g1.UUID,
				author:     u0,
				title:      "把晚间 2 分钟预处理纳入动线，15 分钟内也能吃上现煮热面",
				markdown:   "复盘工作日计时实录（全程 13 分 40 秒，洗锅 30 秒）与不粘锅出沙实验发现：只要在前一晚完成番茄划刀等 2 分钟静态预处理，次日早晨即使执行完整出沙流程也能稳稳控制在 15 分钟内，无需牺牲口感。",
				actions:    []string{actID["a2"], actID["a3"]}, // a3 跨图复用！
				userPrompt: "复用我之前的不粘锅测试和 15 分钟晨间计时实录，论证提前预处理可以把好味道压缩进 15 分钟。",
				aiReply:    "已跨图复用你的不粘锅容错结论与 13 分 40 秒实测记录，论证了静态预处理对晨间动线的压缩效果。",
				hoursAgo:   18,
			},
			{
				key:        "e5",
				graphUUID:  g1.UUID,
				author:     u1,
				title:      "热食现煮之外的备选：焯水过油锁色法解决次日复热青菜发黄",
				markdown:   "在现煮热面动线之外，若需要提前准备次日午间便当，蔬菜复热发黄往往是最大痛点。实测证明，焯水滴 3 滴油并过凉沥干后装盒，次日高火 90 秒仍能保持翠绿与脆感，可与晨间现煮方案互补。",
				actions:    []string{actID["a5"]},
				cites:      []app.CitationInput{{SourceExpressionUUID: exprID["e4"], Stance: "adopt", Opinion: "现煮动线适合早餐，补充午间便当复热场景的绿叶菜保色方案"}},
				userPrompt: "承接 15 分钟现煮动线，用我的焯水过油对照实验补充次日带饭复热场景。",
				aiReply:    "已结合你的便当复热实验与所引用的晨间动线观点，形成早午互补的实操建议。",
				hoursAgo:   10,
			},
		}

		for _, sp := range exprSpecs {
			uid := exprID[sp.key]
			convID := id.Demo("paper-conv", sp.key)
			ts := now.Add(-time.Duration(sp.hoursAgo) * time.Hour)
			if err := tx.Create(&model.ExpressionConversation{
				UUID:                convID,
				GraphUUID:           sp.graphUUID,
				OwnerUUID:           sp.author,
				ExpressionUUID:      &uid,
				NextMessageSequence: 3,
				Version:             1,
				CreatedAt:           ts,
				UpdatedAt:           ts,
			}).Error; err != nil {
				return err
			}
			uAuthor := sp.author
			uMsgID := id.Demo("paper-msg-u", sp.key)
			aMsgID := id.Demo("paper-msg-a", sp.key)
			if err := tx.Create(&model.ExpressionMessage{
				UUID:             uMsgID,
				ConversationUUID: convID,
				SequenceNumber:   1,
				Speaker:          "user",
				AuthorUUID:       &uAuthor,
				Body:             sp.userPrompt,
				ConfirmedAt:      &ts,
				CreatedAt:        ts,
			}).Error; err != nil {
				return err
			}
			if err := tx.Create(&model.ExpressionMessage{
				UUID:             aMsgID,
				ConversationUUID: convID,
				SequenceNumber:   2,
				Speaker:          "ai",
				Body:             sp.aiReply,
				ConfirmedAt:      &ts,
				CreatedAt:        ts.Add(2 * time.Second),
			}).Error; err != nil {
				return err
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
				InputThroughSequence: 1,
				OutputMessageUUID:    &aMsgID,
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

		// 3. 为第一张图下的已有问题（若无则建一条）绑定新模型的最佳回答
		var prob model.GraphProblem
		if err := tx.Where("graph_uuid = ?", g0.UUID).Order("id ASC").First(&prob).Error; err != nil {
			prob = model.GraphProblem{
				UUID:           id.Demo("paper-prob", "p1"),
				GraphUUID:      g0.UUID,
				AuthorUUID:     u0,
				Title:          "如何把番茄面的汤底熬浓又不糊锅？",
				RuleText:       "请结合真实下锅对照记录，说明火候、锅具或备菜处理对汤底浓稠度与糊锅风险的影响。",
				Version:        1,
				LastActivityAt: now,
				CreatedAt:      now.Add(-55 * time.Hour),
				UpdatedAt:      now,
			}
			if err := tx.Create(&prob).Error; err != nil {
				return err
			}
		}
		ans1ID := id.Demo("paper-ans", "ans1")
		ans2ID := id.Demo("paper-ans", "ans2")
		bestID := ans2ID
		bestExpr := exprID["e2"]
		if err := tx.Create(&model.ProblemAnswer{
			UUID:                    ans1ID,
			ProblemUUID:             prob.UUID,
			GraphUUID:               g0.UUID,
			NodeUUID:                exprID["e1"],
			AuthorUUID:              u1,
			ExpressionSnapshot:      exprSpecs[0].markdown,
			ReviewStatus:            "accepted",
			ReviewSummary:           "基于真实盲测给出顺滑度改进方案，成为第 1 代最佳回答。",
			ReviewReasoningMarkdown: "1. 合规性检查：包含 3 人盲测事实与具体 20 秒烫皮参数。\n2. 擂台评优：作为首条合规回答，自动确立为第 1 代最佳。",
			ReviewModel:             "deepseek-reasoner",
			BestGeneration:          1,
			CreatedAt:               now.Add(-49 * time.Hour),
		}).Error; err != nil {
			return err
		}
		if err := tx.Create(&model.ProblemAnswer{
			UUID:                    ans2ID,
			ProblemUUID:             prob.UUID,
			GraphUUID:               g0.UUID,
			NodeUUID:                exprID["e2"],
			AuthorUUID:              u0,
			ExpressionSnapshot:      exprSpecs[1].markdown,
			ReviewStatus:            "accepted",
			ReviewSummary:           "直接回应浓稠与防糊锅两大核心变量，并引用承接首答结论，晋升第 2 代最佳。",
			ReviewReasoningMarkdown: "1. 合规性检查：附带火候对照与锅具对照两条个人行动依据。\n2. 对比第 1 代最佳：在承接顺滑度结论的基础上，补齐了出沙火候、分次加开水与锅具容错三个决定性变量，整体更具可复现性，胜出为第 2 代最佳。",
			ReviewModel:             "deepseek-reasoner",
			ComparedBestAnswerUUID:  &ans1ID,
			BestGeneration:          2,
			CreatedAt:               now.Add(-39 * time.Hour),
		}).Error; err != nil {
			return err
		}
		if err := tx.Model(&model.GraphProblem{}).Where("uuid = ?", prob.UUID).Updates(map[string]any{
			"best_answer_uuid": bestID,
			"best_node_uuid":   bestExpr,
			"best_generation":  2,
			"answer_count":     2,
			"last_activity_at": now.Add(-39 * time.Hour),
		}).Error; err != nil {
			return err
		}
		report.Problems = 1

		// 4. 给第一位演示用户（乔）设置 2 条精选表达
		for i, eid := range []string{exprID["e2"], exprID["e4"]} {
			if err := tx.Create(&model.ProfileHighlight{
				UserUUID:  u0,
				NodeUUID:  eid,
				Position:  uint8(i + 1),
				CreatedAt: now,
			}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	return report, err
}
