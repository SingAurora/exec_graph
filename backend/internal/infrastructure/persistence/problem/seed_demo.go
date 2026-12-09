package problem

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"gorm.io/gorm"
)

// SeedDemoProblemsReport 记录一次问题演示数据导入的新建与跳过数量。
type SeedDemoProblemsReport struct {
	ProblemsCreated int
	ProblemsSkipped int
	AnswersCreated  int
	AnswersSkipped  int
}

type demoAnswerSpec struct {
	Alias              string
	NodeUUID           string
	ComparedBestAlias  string
	BestGeneration     uint32
	IsBest             bool
	MinutesOffset      int
	ReviewSummary      string
	ReviewReasoningRaw string
}

type demoProblemSpec struct {
	Alias               string
	GraphUUID           string
	AuthorUUID          string
	AuthorFromNodeUUID  string
	Title               string
	DescriptionMarkdown string
	CitationRule        string
	RuleText            string
	MinutesOffset       int
	Answers             []demoAnswerSpec
}

// SeedDemoProblems 幂等地向现有演示行动图写入涵盖空问题、单代最佳、多代演进与多问题关联的测试数据。
func SeedDemoProblems(ctx context.Context, db *gorm.DB) (SeedDemoProblemsReport, error) {
	var report SeedDemoProblemsReport
	baseTime := time.Date(2026, 12, 8, 12, 0, 0, 0, time.UTC)
	specs := buildDemoProblemSpecs()

	err := db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		for _, spec := range specs {
			var graphCount int64
			if err := tx.Model(&model.Graph{}).Where("uuid = ? AND deleted_at IS NULL", spec.GraphUUID).Count(&graphCount).Error; err != nil {
				return fmt.Errorf("检查目标图 %s: %w", spec.GraphUUID, err)
			}
			if graphCount == 0 {
				return fmt.Errorf("目标行动图不存在或已删除: %s", spec.GraphUUID)
			}

			authorUUID := spec.AuthorUUID
			if authorUUID == "" && spec.AuthorFromNodeUUID != "" {
				node, err := loadSeedNode(tx, spec.AuthorFromNodeUUID)
				if err != nil {
					return err
				}
				authorUUID = node.AuthorUUID
			}
			if authorUUID == "" {
				return fmt.Errorf("演示问题 %s 缺少有效发起人", spec.Title)
			}

			problemUUID := id.Demo("problem", spec.Alias)
			createdAt := baseTime.Add(time.Duration(spec.MinutesOffset) * time.Minute)
			lastActivityAt := createdAt

			var existingProblem model.GraphProblem
			findErr := tx.Where("uuid = ?", problemUUID).Take(&existingProblem).Error
			if findErr != nil && !errors.Is(findErr, gorm.ErrRecordNotFound) {
				return fmt.Errorf("查询演示问题 %s: %w", spec.Alias, findErr)
			}

			problemExists := findErr == nil
			if !problemExists {
				row := model.GraphProblem{
					UUID:                problemUUID,
					GraphUUID:           spec.GraphUUID,
					AuthorUUID:          authorUUID,
					Title:               spec.Title,
					DescriptionMarkdown: spec.DescriptionMarkdown,
					CitationRule:        spec.CitationRule,
					RuleText:            spec.RuleText,
					BestGeneration:      0,
					AnswerCount:         0,
					Version:             1,
					LastActivityAt:      createdAt,
					CreatedAt:           createdAt,
					UpdatedAt:           createdAt,
				}
				if err := tx.Create(&row).Error; err != nil {
					return fmt.Errorf("写入演示问题 %s: %w", spec.Alias, err)
				}
				existingProblem = row
				report.ProblemsCreated++
			} else {
				report.ProblemsSkipped++
			}

			bestAnswerUUID := existingProblem.BestAnswerUUID
			bestNodeUUID := existingProblem.BestNodeUUID
			bestGeneration := existingProblem.BestGeneration
			answerCount := existingProblem.AnswerCount
			newAnswersAdded := false

			for _, ans := range spec.Answers {
				answerUUID := id.Demo("problem-answer", ans.Alias)
				node, err := loadSeedNode(tx, ans.NodeUUID)
				if err != nil {
					return err
				}
				if node.GraphUUID != spec.GraphUUID {
					return fmt.Errorf("演示回答节点 %s 不属于图 %s", ans.NodeUUID, spec.GraphUUID)
				}
				snapshot, err := loadSeedExpressionSnapshot(tx, node)
				if err != nil {
					return err
				}

				var existingAns model.ProblemAnswer
				ansFindErr := tx.Where("uuid = ?", answerUUID).Take(&existingAns).Error
				if ansFindErr != nil && !errors.Is(ansFindErr, gorm.ErrRecordNotFound) {
					return fmt.Errorf("查询演示回答 %s: %w", ans.Alias, ansFindErr)
				}
				if ansFindErr == nil {
					if existingAns.NodeUUID != node.UUID {
						if err := tx.Model(&model.ProblemAnswer{}).Where("uuid = ?", answerUUID).Updates(map[string]any{
							"node_uuid":                 node.UUID,
							"author_uuid":               node.AuthorUUID,
							"expression_snapshot":       snapshot,
							"review_summary":            ans.ReviewSummary,
							"review_reasoning_markdown": ans.ReviewReasoningRaw,
						}).Error; err != nil {
							return fmt.Errorf("同步演示回答节点 %s: %w", ans.Alias, err)
						}
						if existingProblem.BestAnswerUUID != nil && *existingProblem.BestAnswerUUID == answerUUID {
							bestNodeUUID = &node.UUID
							newAnswersAdded = true
						}
					}
					report.AnswersSkipped++
					continue
				}

				var comparedBestUUID *string
				if ans.ComparedBestAlias != "" {
					idStr := id.Demo("problem-answer", ans.ComparedBestAlias)
					comparedBestUUID = &idStr
				}

				ansCreatedAt := baseTime.Add(time.Duration(ans.MinutesOffset) * time.Minute)
				answerRow := model.ProblemAnswer{
					UUID:                    answerUUID,
					ProblemUUID:             problemUUID,
					GraphUUID:               spec.GraphUUID,
					NodeUUID:                node.UUID,
					AuthorUUID:              node.AuthorUUID,
					ExpressionSnapshot:      snapshot,
					ReviewStatus:            "accepted",
					ReviewSummary:           ans.ReviewSummary,
					ReviewReasoningMarkdown: ans.ReviewReasoningRaw,
					ReviewModel:             "demo-reviewer",
					ComparedBestAnswerUUID:  comparedBestUUID,
					BestGeneration:          ans.BestGeneration,
					CreatedAt:               ansCreatedAt,
				}
				if err := tx.Create(&answerRow).Error; err != nil {
					return fmt.Errorf("写入演示回答 %s: %w", ans.Alias, err)
				}
				report.AnswersCreated++
				newAnswersAdded = true

				if ansCreatedAt.After(lastActivityAt) {
					lastActivityAt = ansCreatedAt
				}
				if ans.IsBest && ans.BestGeneration >= bestGeneration {
					bestAnswerUUID = &answerUUID
					bestNodeUUID = &node.UUID
					bestGeneration = ans.BestGeneration
				}
			}

			if newAnswersAdded {
				var totalAccepted int64
				if err := tx.Model(&model.ProblemAnswer{}).
					Where("problem_uuid = ? AND review_status = ?", problemUUID, "accepted").
					Count(&totalAccepted).Error; err != nil {
					return fmt.Errorf("统计演示问题回答数 %s: %w", spec.Alias, err)
				}
				answerCount = uint32(totalAccepted)
				updates := map[string]any{
					"best_answer_uuid": bestAnswerUUID,
					"best_node_uuid":   bestNodeUUID,
					"best_generation":  bestGeneration,
					"answer_count":     answerCount,
					"last_activity_at": lastActivityAt,
					"updated_at":       lastActivityAt,
				}
				if err := tx.Model(&model.GraphProblem{}).Where("uuid = ?", problemUUID).Updates(updates).Error; err != nil {
					return fmt.Errorf("更新演示问题最佳快照 %s: %w", spec.Alias, err)
				}
			}
		}
		return nil
	})
	return report, err
}

func loadSeedNode(tx *gorm.DB, nodeUUID string) (model.ActionNode, error) {
	var node model.ActionNode
	err := tx.Where("uuid = ?", nodeUUID).Take(&node).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return model.ActionNode{}, fmt.Errorf("演示回答关联节点不存在: %s", nodeUUID)
	}
	if err != nil {
		return model.ActionNode{}, fmt.Errorf("读取演示节点 %s: %w", nodeUUID, err)
	}
	return node, nil
}

func loadSeedExpressionSnapshot(tx *gorm.DB, node model.ActionNode) (string, error) {
	var state model.DocumentState
	err := tx.Where("node_uuid = ? AND kind = ?", node.UUID, "expression").Take(&state).Error
	if err != nil && !errors.Is(err, gorm.ErrRecordNotFound) {
		return "", fmt.Errorf("读取节点文档状态 %s: %w", node.UUID, err)
	}
	if err == nil && state.EffectiveVersionUUID != nil {
		var version model.DocumentVersion
		vErr := tx.Where("uuid = ?", *state.EffectiveVersionUUID).Take(&version).Error
		if vErr != nil && !errors.Is(vErr, gorm.ErrRecordNotFound) {
			return "", fmt.Errorf("读取节点文档版本 %s: %w", *state.EffectiveVersionUUID, vErr)
		}
		if vErr == nil && strings.TrimSpace(version.Markdown) != "" {
			return version.Markdown, nil
		}
	}
	return node.ObjectiveMarkdown, nil
}

func buildDemoProblemSpecs() []demoProblemSpec {
	return []demoProblemSpec{
		{
			Alias:               "tomato-soup-density",
			GraphUUID:           "e157d035-de80-4d9e-90cd-25bd80fab02d",
			AuthorUUID:          "d643b1f0-8372-4c68-9ce3-fc085d0f7843",
			Title:               "如何把番茄面的汤底熬浓又不糊锅",
			DescriptionMarkdown: "很多人照着食谱熬番茄汤底，要么水多寡淡，要么收汁时糊底发苦。希望能结合真实下锅复盘，总结出可重复、对火候容错高的做法。",
			CitationRule:        "cite_best",
			RuleText:            "1. 回应需结合实际下锅操作或复盘经验，不能只给抽象概念。\n2. 明确说明番茄处理方式、关键时间点或火候控制变量。\n3. 评优标准：条件交代越具体、别人越容易直接复现而不翻车，排序越优。",
			MinutesOffset:       0,
			Answers: []demoAnswerSpec{
				{
					Alias:          "tomato-soup-density-a1",
					NodeUUID:       "c0f28d83-1e30-41e0-9e16-9ca72a0746ff",
					BestGeneration: 1,
					IsBest:         true,
					MinutesOffset:  15,
					ReviewSummary:  "首条合规回答：清楚提出保留核心步骤并替换不合手环节的复现思路，自动成为第 1 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：本问题设置为要求引用当前最佳回答（` + "`cite_best`" + `），当前为第 1 条有效回答，按规则豁免前置引用。
- **文本要求校验**：表达来自真实做面复盘，强调先稳住出沙炒底的关键步骤再按自家锅具调整，符合“结合实操复盘并指出关键变量”的要求。

### 第二步：最佳回答评选
- 作为本问题下首位通过评审的回答，自动确立为 **第 1 代最佳回答**，供后续尝试在此基础上继续校准水量与火候细节。`,
				},
				{
					Alias:             "tomato-soup-density-a2",
					NodeUUID:          "e0bb2fa7-7bfc-4430-acf2-5793ab66cb8d",
					ComparedBestAlias: "tomato-soup-density-a1",
					BestGeneration:    2,
					IsBest:            true,
					MinutesOffset:     45,
					ReviewSummary:     "更具体地补齐了自家锅具下的水量与酸甜度比例校准，显式引用并推进了第 1 代最佳结论，升格为第 2 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：已正确引用当前第 1 代最佳回答（节点 #2），形成明确演进链条。
- **文本要求校验**：补充了具体配料分量与口感偏差后的调整依据，符合可复现实验要求。

### 第二步：与第 1 代最佳逐项对比
- **结论完整性**：第 1 代提出了“留住关键步骤”的框架，本回答进一步给出了“分量需按锅体和食材酸度自校准”的落地判定点。
- **可复现性**：新手照做时最容易在加水比例上失手，本回答直接针对这一痛点补齐了判据，实用性更强。

### 评审结论
判定超越原第 1 代最佳回答，晋升为 **第 2 代最佳回答**。`,
				},
			},
		},
		{
			Alias:               "recipe-key-variables",
			GraphUUID:           "e157d035-de80-4d9e-90cd-25bd80fab02d",
			AuthorUUID:          "46863d2e-a547-479b-a820-b5e3b25d0ac4",
			Title:               "复现别人的菜谱时，哪些变量最值得记录",
			DescriptionMarkdown: "同样照着做一碗面，锅具材质、火力和食材含水率不同，结果常常差很远。想收集大家在复现过程中真正起决定作用的记录维度。",
			CitationRule:        "cite_latest",
			RuleText:            "1. 结合具体菜谱复现案例，列出至少一类容易被忽略的环境变量（火候、顺序、锅具、水量等）。\n2. 评优标准：区分“必须对齐的关键约束”和“可弹性替换的习惯”，越有指导价值越优。",
			MinutesOffset:       60,
			Answers: []demoAnswerSpec{
				{
					Alias:          "recipe-key-variables-a1",
					NodeUUID:       "46014c9f-83c0-42aa-961a-ea407a4aa4d0",
					BestGeneration: 1,
					IsBest:         true,
					MinutesOffset:  75,
					ReviewSummary:  "首条合规回答：从加班后煮面的可控感出发提炼关键变量清单，确立为第 1 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：本问题采用接力引用规则（` + "`cite_latest`" + `），首条回答直接进入合规评审。
- **文本要求校验**：表达清晰拆解了影响下班煮面成败的几个可控动作，满足实操案例与关键变量要求。

### 第二步：最佳回答评选
- 成为本问题 **第 1 代最佳回答**，奠定了“可控变量优先”的讨论基准。`,
				},
				{
					Alias:             "recipe-key-variables-a2",
					NodeUUID:          "f603e2d8-ffff-43a3-9114-b7451879034a",
					ComparedBestAlias: "recipe-key-variables-a1",
					BestGeneration:    0,
					IsBest:            false,
					MinutesOffset:     110,
					ReviewSummary:     "满足接力引用与火候观察要求，作为有效视角保留；但在变量体系完整度上暂未超越第 1 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：已引用上一条有效回答（节点 #1），满足 ` + "`cite_latest`" + ` 链条要求。
- **文本要求校验**：指出了“火候比固定下锅顺序更决定结果”的反直觉经验，论点扎实且合规。

### 第二步：与第 1 代最佳逐项对比
- **聚焦深度**：本回答在“火候优先于顺序”这一单点上修正非常敏锐。
- **体系覆盖度**：第 1 代最佳覆盖了可控感建立所需的全套基准变量；本回答更适合作为重要补充观察，整体普适框架尚未全面超越第 1 代。

### 评审结论
判定为 **合规回答（有效保留）**，当前最佳仍保持第 1 代。`,
				},
			},
		},
		{
			Alias:               "quick-weeknight-noodles",
			GraphUUID:           "e157d035-de80-4d9e-90cd-25bd80fab02d",
			AuthorUUID:          "d643b1f0-8372-4c68-9ce3-fc085d0f7843",
			Title:               "下班后半小时快手煮面的最小步骤",
			DescriptionMarkdown: "工作日晚回家精力有限，既想吃得热乎踏实，又不想洗一堆锅碗。希望能收敛出一套 20～30 分钟可稳定完成的最小行动流。",
			CitationRule:        "open",
			RuleText:            "1. 聚焦省时、低洗碗负担且真实做过的方案。\n2. 评优标准：前置条件透明、失败率低、能明确告诉后来者在什么条件下可以照做或跳过哪一步。",
			MinutesOffset:       130,
			Answers: []demoAnswerSpec{
				{
					Alias:          "quick-weeknight-noodles-a1",
					NodeUUID:       "4f198b37-b5d9-446a-ab55-de7bede2853c",
					BestGeneration: 1,
					IsBest:         true,
					MinutesOffset:  145,
					ReviewSummary:  "首条合规回答：优先盘点并用完手边快过期食材的一锅煮方案，省事省心，成为第 1 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：开放讨论规则（` + "`open`" + `），无强制指定引用。
- **文本要求校验**：结合实际下班清理冰箱剩菜与快手煮面经历，落实了省时和低洗碗负担的要求。

### 第二步：最佳回答评选
- 作为问题下首条有效回答，成为 **第 1 代最佳回答**。`,
				},
				{
					Alias:             "quick-weeknight-noodles-a2",
					NodeUUID:          "60528cd4-a3e9-4ada-8d30-c85775ae8bf8",
					ComparedBestAlias: "quick-weeknight-noodles-a1",
					BestGeneration:    2,
					IsBest:            true,
					MinutesOffset:     180,
					ReviewSummary:     "接续清库存思路并补齐了复现条件不对齐时的边界处理，防止照搬翻车，晋升第 2 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：开放讨论规则（` + "`open`" + `），合规通过。
- **文本要求校验**：指出当厨房条件与原方案不一致时，不应把偏离条件的尝试直接算作复现失败，贴合“前置条件透明”要求。

### 第二步：与第 1 代最佳逐项对比
- **防翻车边界**：第 1 代提供了删繁就简的原则，本回答进一步界定了条件不匹配时的判断标准，对不同厨房条件下的快手操作指导性更高。

### 评审结论
判定更优，刷新为 **第 2 代最佳回答**。`,
				},
			},
		},
		{
			Alias:               "rosemary-cutting-rescue",
			GraphUUID:           "77b4fb1c-d024-44d7-8103-968adc5510c3",
			AuthorFromNodeUUID:  "4ac3206b-757b-421d-95e7-d469a68e3542",
			Title:               "夏季扦插迷迭香发软发黑怎么抢救",
			DescriptionMarkdown: "高温高湿环境下阳台扦插香草很容易枝条萎蔫或基部发黑，想沉淀一套可第一时间判断和止损的实操顺序。",
			CitationRule:        "cite_best",
			RuleText:            "1. 必须基于真实养护与抢救记录，交代光照、通风、基质湿度调整顺序。\n2. 评优标准：判断信号明确、避免盲目换盆加重损伤。",
			MinutesOffset:       200,
			Answers: []demoAnswerSpec{
				{
					Alias:          "rosemary-cutting-rescue-a1",
					NodeUUID:       "4ac3206b-757b-421d-95e7-d469a68e3542",
					BestGeneration: 1,
					IsBest:         true,
					MinutesOffset:  215,
					ReviewSummary:  "首条合规回答：给出了扦插发软后先调光水而非盲目丢弃的稳定处置顺序，成为第 1 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：要求引用当前最佳回答（` + "`cite_best`" + `），本回答为首条记录，豁免前置引用。
- **文本要求校验**：详细总结了发软初期优先调整光水环境、暂缓丢弃并观察恢复信号的判断方式，完全符合题目要求。

### 第二步：最佳回答评选
- 成为本问题 **第 1 代最佳回答**。`,
				},
			},
		},
		{
			Alias:               "commuter-bike-creak-check",
			GraphUUID:           "976b3a33-5788-4441-bfef-5b857a928cc4",
			AuthorFromNodeUUID:  "ebb66c8c-3566-4670-8550-df0c32534b8c",
			Title:               "通勤车骑行异响如何按步骤排查",
			DescriptionMarkdown: "每天通勤骑行时一旦链条或五通附近出现异响，很难一眼看出问题。希望能总结出一套低成本、不乱拆的排查顺序。",
			CitationRule:        "open",
			RuleText:            "1. 需按排查顺序说明如何定位异响来源（踩踏/滑行/特定齿比）。\n2. 评优标准：普通工具即可完成、能减少误拆误换零件。",
			MinutesOffset:       240,
			Answers: []demoAnswerSpec{
				{
					Alias:          "commuter-bike-creak-check-a1",
					NodeUUID:       "ebb66c8c-3566-4670-8550-df0c32534b8c",
					BestGeneration: 1,
					IsBest:         true,
					MinutesOffset:  255,
					ReviewSummary:  "首条合规回答：提出“先排查异响工况来源再动手拆修”的原则，避免无效返工，成为第 1 代最佳。",
					ReviewReasoningRaw: `### 第一步：规则合规检查
- **引用规则**：开放规则（` + "`open`" + `），合规通过。
- **文本要求校验**：从实际通勤修车经历总结出先定位声源再调整的顺序，有效降低误判成本。

### 第二步：最佳回答评选
- 确立为 **第 1 代最佳回答**。`,
				},
			},
		},
		{
			Alias:               "bento-greens-reheat",
			GraphUUID:           "85e289de-06fd-4634-a224-7e3f499d50a7",
			AuthorFromNodeUUID:  "44bc94c2-1914-4fcd-a1ba-a438c2849057",
			Title:               "带饭第二天复热怎么避免青菜发黄变软",
			DescriptionMarkdown: "工作日带便当时，绿叶菜经过隔夜冷藏和微波炉复热经常发黄出汤，希望能收集真正试过好用的选菜与装盒方案。",
			CitationRule:        "cite_best",
			RuleText:            "1. 需结合真实做便当与复热体验，说明菜品选择或焯水/装盒细节。\n2. 评优标准：第二天口感仍脆爽、操作不增加过多早起负担。",
			MinutesOffset:       280,
			Answers:             nil,
		},
	}
}
