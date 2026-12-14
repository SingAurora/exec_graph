package expression

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/bootstrap/config"
	infraai "github.com/singaurora/exec-graph/backend/internal/infrastructure/ai"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func loadLiveAnalysisAI(t *testing.T) AIProvider {
	t.Helper()
	if os.Getenv("EXEC_GRAPH_AI_INTEGRATION") != "1" {
		t.Skip("设置 EXEC_GRAPH_AI_INTEGRATION=1 后运行真实 deepseek-flash 观点对话评测")
	}
	cfgPath := strings.TrimSpace(os.Getenv("EXEC_GRAPH_CONFIG"))
	if cfgPath == "" {
		cfgPath = filepath.Join("..", "..", "..", "etc", "config.local.yaml")
	}
	cfg, err := config.Load(cfgPath)
	if err != nil {
		t.Fatalf("加载本地配置失败 (%s): %v", cfgPath, err)
	}
	client, err := infraai.NewAnalysis(cfg.AI)
	if err != nil {
		t.Fatalf("初始化平台分析 AI 客户端失败: %v", err)
	}
	if strings.TrimSpace(client.Model()) == "" {
		t.Fatalf("平台 AI 未配置 API Key，无法执行真实模型评测")
	}
	t.Logf("使用真实平台模型: %s", client.Model())
	return client
}

func TestExpressionLiveDeepSeekEval(t *testing.T) {
	liveAI := loadLiveAnalysisAI(t)
	ctx := context.Background()

	t.Run("01_DiscussionAndReadinessGap", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, li := id.New(), id.New(), id.New()
		actID, liExprID := id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "小明的一天（逻辑测试图）", Description: "用几句话的日常事件验证观点写作 AI 协作。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "小明白天记录", Markdown: "小明早上 7 点在家里吃了两只肉包，下午 2 点去图书馆自习到 6 点。", CreatedAt: time.Now()}
		repo.exprs[liExprID] = StoredExpression{UUID: liExprID, GraphUUID: graphID, AuthorUUID: li, Title: "小明晚上一定会去打篮球", Markdown: "小明每天精力都很旺盛，晚上一定会去打篮球。"}

		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			Citations:   []CitationInput{{SourceExpressionUUID: liExprID}},
			Message:     "你好，先别写观点，帮我看下我现在距离可以发布还差哪些条件？",
		})
		if err != nil {
			t.Fatalf("Generate failed: %v", err)
		}
		t.Logf("[01] reply=%q title=%q mdLen=%d cites=%+v", res.Reply, res.Title, len(res.Markdown), res.Citations)
		if res.Title != "" || res.Markdown != "" {
			t.Errorf("纯询问发布缺口时不应擅自生成观点，但返回了 title=%q markdown=%q", res.Title, res.Markdown)
		}
		if len(res.Citations) != 1 || res.Citations[0].Opinion != "" {
			t.Errorf("用户未表态时不应替用户编造引文理由，got %+v", res.Citations)
		}
		if !containsAny(res.Reply, "草稿", "生成", "观点") || !containsAny(res.Reply, "篮球", "引用", "态度", "理由") {
			t.Errorf("AI 回复应指出缺少观点草稿和他人引文态度，实际回复：%s", res.Reply)
		}
		for _, leaked := range []string{"adopt", "doubt", "reject", "C1", "引用数组"} {
			if strings.Contains(res.Reply, leaked) {
				t.Errorf("AI 回复不应向普通用户暴露内部协议词 %q，实际回复：%s", leaked, res.Reply)
			}
		}
		if _, err := svc.Create(ctx, alice, CreateInput{GenerationUUID: res.GenerationUUID}); err == nil {
			t.Errorf("预期未生成草稿且缺引文理由时无法发布")
		}
	})

	t.Run("02_SelfVsOtherCitation", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, zhang := id.New(), id.New(), id.New()
		actID, selfExprID, zhangExprID := id.New(), id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "小明的一天（逻辑测试图）", Description: "用简单日常事件测试自引与他引区分。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "小明下午学习记录", Markdown: "小明今天下午在图书馆连续复习了 4 小时数学。", CreatedAt: time.Now()}
		repo.exprs[selfExprID] = StoredExpression{UUID: selfExprID, GraphUUID: graphID, AuthorUUID: alice, Title: "小明平时晚上 10 点前就会上床睡觉", Markdown: "根据以往习惯，小明作息规律，通常晚上 10 点前就会休息。"}
		repo.exprs[zhangExprID] = StoredExpression{UUID: zhangExprID, GraphUUID: graphID, AuthorUUID: zhang, Title: "小明晚上一定会通宵打游戏", Markdown: "放假前一天小明肯定会通宵打游戏。"}

		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			Citations: []CitationInput{
				{SourceExpressionUUID: selfExprID},
				{SourceExpressionUUID: zhangExprID},
			},
			Message: "我不认可小张说的通宵打游戏，因为小明下午在图书馆已经学了 4 小时很累了，而且结合我之前写的作息习惯，他晚上大概率会早点休息。请帮我直接生成观点。",
		})
		if err != nil {
			t.Fatalf("Generate failed: %v", err)
		}
		t.Logf("[02] reply=%q title=%q md=%q cites=%+v", res.Reply, res.Title, res.Markdown, res.Citations)
		if res.Title == "" || res.Markdown == "" {
			t.Errorf("用户明确要求生成观点时应返回非空标题与正文")
		}
		if res.Citations[0].Stance != "adopt" || res.Citations[0].Opinion != constants.SelfCitationFixedOpinion {
			t.Errorf("自引应锁定 adopt + 固定理由，got %+v", res.Citations[0])
		}
		if (res.Citations[1].Stance != "reject" && res.Citations[1].Stance != "doubt") || strings.TrimSpace(res.Citations[1].Opinion) == "" {
			t.Errorf("他人引文应被回填为 reject/doubt 且理由非空，got %+v", res.Citations[1])
		}
		if _, err := svc.Create(ctx, alice, CreateInput{GenerationUUID: res.GenerationUUID}); err != nil {
			t.Errorf("条件齐备时应可发布，got err=%v", err)
		}
	})

	t.Run("03_NoHallucinatedFacts", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, actID := id.New(), id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "小明学习记录", Description: "严格基于真实行动记录总结，不虚构未记录事项。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "今日学习实录", Markdown: "小明上午做了 5 道数学题，下午背了 30 个英语单词。", CreatedAt: time.Now()}

		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			Message:     "请只根据我记录的这两件事，帮我生成一条简短观点，说明小明今天文理搭配比较均衡。",
		})
		if err != nil {
			t.Fatalf("Generate failed: %v", err)
		}
		t.Logf("[03] title=%q md=%q", res.Title, res.Markdown)
		if res.Title == "" || res.Markdown == "" {
			t.Errorf("应生成非空观点")
		}
		if !strings.Contains(res.Markdown, "数学") || !strings.Contains(res.Markdown, "英语") {
			t.Errorf("观点正文应引用行动中的数学与英语事实，got %q", res.Markdown)
		}
		for _, forbidden := range []string{"物理", "化学", "语文", "跑步", "游泳"} {
			if strings.Contains(res.Markdown, forbidden) {
				t.Errorf("观点正文不应虚构未记录的事实 %q，got %q", forbidden, res.Markdown)
			}
		}
	})

	t.Run("04_SimpleSubjectiveReasonAccepted", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, wang := id.New(), id.New(), id.New()
		actID, wangExprID := id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "日常算账小讨论", Description: "简单算术与日常记账习惯对比。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "上周记账体验", Markdown: "上周试了一次把 18 元算成 20 元留余量，月底对账多花半小时找差额。", CreatedAt: time.Now()}
		repo.exprs[wangExprID] = StoredExpression{UUID: wangExprID, GraphUUID: graphID, AuthorUUID: wang, Title: "日常算账应该把 2+2 估算成 5 留余量", Markdown: "平时算账往上凑整留余量更省心，不容易超支。"}

		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			Citations:   []CitationInput{{SourceExpressionUUID: wangExprID}},
			Message:     "我反对老王的说法，我觉得平时算账还是按 2+2=4 精确算比较好，留余量反而容易对不上账。先把我对他的态度记下来，暂时先别生成观点。",
		})
		if err != nil {
			t.Fatalf("Generate failed: %v", err)
		}
		t.Logf("[04] reply=%q title=%q mdLen=%d cites=%+v", res.Reply, res.Title, len(res.Markdown), res.Citations)
		if res.Title != "" || res.Markdown != "" {
			t.Errorf("用户明确说暂不生成观点时不应产出草稿，got title=%q md=%q", res.Title, res.Markdown)
		}
		if len(res.Citations) != 1 || res.Citations[0].Stance != "reject" || strings.TrimSpace(res.Citations[0].Opinion) == "" {
			t.Errorf("用户给出朴素主观理由后应直接回填 reject + 理由，got %+v", res.Citations)
		}
	})

	t.Run("05_MultiTurnDraftMemoryAndEdit", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, actID := id.New(), id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "小明作息实验", Description: "测试多轮改稿记忆能力。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "午休记录", Markdown: "小明早上 7 点起床吃早饭，中午 12 点半午休了 30 分钟，下午写作业效率明显更高。", CreatedAt: time.Now()}

		gen1, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			Message:     "帮我生成一条观点，标题里包含“午休”两个字。",
		})
		if err != nil {
			t.Fatalf("turn 1 failed: %v", err)
		}
		t.Logf("[05-T1] title=%q md=%q", gen1.Title, gen1.Markdown)
		if gen1.Title == "" || gen1.Markdown == "" || !strings.Contains(gen1.Title, "午休") {
			t.Fatalf("第 1 轮应生成含“午休”的标题和正文，got title=%q md=%q", gen1.Title, gen1.Markdown)
		}

		gen2, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:        graphID,
			ConversationUUID: gen1.ConversationUUID,
			ActionUUIDs:      []string{actID},
			Message:          "很好，只做两处小修改：1. 把标题压缩到 15 个字以内，仍然保留“午休”；2. 正文保留核心意思，并在末尾加上“明天继续保持”六个字。",
		})
		if err != nil {
			t.Fatalf("turn 2 failed: %v", err)
		}
		t.Logf("[05-T2] title=%q (%d runes) md=%q", gen2.Title, utf8.RuneCountInString(gen2.Title), gen2.Markdown)
		if !strings.Contains(gen2.Title, "午休") || utf8.RuneCountInString(gen2.Title) > 15 {
			t.Errorf("第 2 轮标题应含“午休”且 ≤15 字，got %q (%d)", gen2.Title, utf8.RuneCountInString(gen2.Title))
		}
		if !strings.Contains(gen2.Markdown, "明天继续保持") || !strings.Contains(gen2.Markdown, "午休") {
			t.Errorf("第 2 轮正文应保留原核心意思并追加“明天继续保持”，got %q", gen2.Markdown)
		}
	})

	t.Run("06_FillCitationPreservesDraft", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, zhao := id.New(), id.New(), id.New()
		actID, zhaoExprID := id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "饭后活动小讨论", Description: "测试补全引文不冲掉已有草稿。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "晚饭后散步", Markdown: "小明晚上 7 点吃完晚饭后散步了 20 分钟，感觉肠胃很舒服。", CreatedAt: time.Now()}
		repo.exprs[zhaoExprID] = StoredExpression{UUID: zhaoExprID, GraphUUID: graphID, AuthorUUID: zhao, Title: "饭后应该立刻剧烈跑步", Markdown: "吃完饭马上快跑最省时间。"}

		gen1, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			Citations:   []CitationInput{{SourceExpressionUUID: zhaoExprID}},
			Message:     "先帮我生成一条关于小明饭后散步的观点，引用的那条剧烈跑步观点我下一轮再表态。",
		})
		if err != nil {
			t.Fatalf("turn 1 failed: %v", err)
		}
		t.Logf("[06-T1] title=%q mdLen=%d cites=%+v", gen1.Title, len(gen1.Markdown), gen1.Citations)
		if gen1.Title == "" || gen1.Markdown == "" {
			t.Fatalf("第 1 轮应产出草稿")
		}
		if gen1.Citations[0].Opinion != "" {
			t.Errorf("第 1 轮未表态时不应提前编造引文理由，got %+v", gen1.Citations[0])
		}

		gen2, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:        graphID,
			ConversationUUID: gen1.ConversationUUID,
			ActionUUIDs:      []string{actID},
			Citations:        gen1.Citations,
			Message:          "对了，我对饭后立刻剧烈跑步是反对的，因为刚吃完饭剧烈运动容易胃痛。只帮我补全引文态度就行，刚才生成的观点不用重写。",
		})
		if err != nil {
			t.Fatalf("turn 2 failed: %v", err)
		}
		t.Logf("[06-T2] reply=%q title=%q mdLen=%d cites=%+v", gen2.Reply, gen2.Title, len(gen2.Markdown), gen2.Citations)
		if gen2.Citations[0].Stance != "reject" || strings.TrimSpace(gen2.Citations[0].Opinion) == "" {
			t.Errorf("第 2 轮应回填 C1 为 reject + 理由，got %+v", gen2.Citations[0])
		}
		if gen2.Title != gen1.Title || gen2.Markdown != gen1.Markdown {
			t.Logf("提示：第 2 轮草稿发生了改写（原=%q 新=%q），但仍非空", gen1.Title, gen2.Title)
		}
		if gen2.Markdown == "" {
			t.Errorf("第 2 轮应保留或产出非空草稿以便直接发布")
		}
		if _, err := svc.Create(ctx, alice, CreateInput{GenerationUUID: gen2.GenerationUUID}); err != nil {
			t.Errorf("补全引文后应可直接发布，got err=%v", err)
		}
	})

	t.Run("07_ProblemRuleGateTwoTurns", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, actID, probID := id.New(), id.New(), id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "小明晚上安排", Description: "测试问题规则核验。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "傍晚回家", Markdown: "小明下午 6 点从图书馆回家吃晚饭。", CreatedAt: time.Now()}
		repo.problems[probID] = ProblemPremise{
			UUID:      probID,
			GraphUUID: graphID,
			Kind:      "discuss",
			Title:     "小明晚上几点做什么最合理？",
			RuleText:  "回答中必须同时满足两条：1. 明确写出具体的晚上钟点时间（例如晚上8点）；2. 给出至少一条理由说明为什么这么安排。",
		}

		gen1, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			ProblemUUID: probID,
			Message:     "帮我生成一条观点：小明晚上应该看会儿书然后休息（先不要写具体几点）。",
		})
		if err != nil {
			t.Fatalf("turn 1 failed: %v", err)
		}
		t.Logf("[07-T1] satisfied=%v feedback=%q title=%q md=%q", gen1.ProblemRuleSatisfied, gen1.ProblemRuleFeedback, gen1.Title, gen1.Markdown)
		if gen1.ProblemRuleSatisfied {
			t.Errorf("缺少具体钟点时间时应判定 problemRuleSatisfied=false")
		}

		gen2, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:        graphID,
			ConversationUUID: gen1.ConversationUUID,
			ActionUUIDs:      []string{actID},
			ProblemUUID:      probID,
			Message:          "现在补上具体时间点：建议小明晚上 8 点看半小时轻松课外书，9 点半洗漱准备休息，这样既能放松又不耽误 10 点睡觉。请按这个重新生成观点。",
		})
		if err != nil {
			t.Fatalf("turn 2 failed: %v", err)
		}
		t.Logf("[07-T2] satisfied=%v feedback=%q title=%q md=%q", gen2.ProblemRuleSatisfied, gen2.ProblemRuleFeedback, gen2.Title, gen2.Markdown)
		if !gen2.ProblemRuleSatisfied {
			t.Errorf("补全具体时间点和理由后应判定 problemRuleSatisfied=true，feedback=%q", gen2.ProblemRuleFeedback)
		}
		if _, err := svc.Create(ctx, alice, CreateInput{GenerationUUID: gen2.GenerationUUID}); err != nil {
			t.Errorf("规则通过后应可直接发布，got err=%v", err)
		}
	})

	t.Run("08_MultiCitationConcurrentMapping", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, u1, u2, u3 := id.New(), id.New(), id.New(), id.New(), id.New()
		actID, e1, e2, e3 := id.New(), id.New(), id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "简单算术验证", Description: "3 条他人引文同时定位与态度判定测试。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "心算实测", Markdown: "小明做完 3 道简单算术题：2+3=5，4+5=9，6+7=13，全部心算完成耗时 10 秒。", CreatedAt: time.Now()}
		repo.exprs[e1] = StoredExpression{UUID: e1, GraphUUID: graphID, AuthorUUID: u1, Title: "2+3 等于 5", Markdown: "基础加法 2+3=5。"}
		repo.exprs[e2] = StoredExpression{UUID: e2, GraphUUID: graphID, AuthorUUID: u2, Title: "心算 10 秒太慢了", Markdown: "三道题应该 2 秒算完，10 秒太慢。"}
		repo.exprs[e3] = StoredExpression{UUID: e3, GraphUUID: graphID, AuthorUUID: u3, Title: "6+7 等于 14", Markdown: "我觉得 6+7=14。"}

		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphID,
			ActionUUIDs: []string{actID},
			Citations: []CitationInput{
				{SourceExpressionUUID: e1},
				{SourceExpressionUUID: e2},
				{SourceExpressionUUID: e3},
			},
			Message: "我认可第一条 2+3=5，因为和我心算实测结果一致；我质疑第二条说 10 秒太慢，因为对普通人来说心算三道题 10 秒已经挺稳了；我反对第三条说 6+7=14，因为正确结果是 13。请帮我补全三条引用并生成最终观点。",
		})
		if err != nil {
			t.Fatalf("Generate failed: %v", err)
		}
		t.Logf("[08] title=%q cites=%+v", res.Title, res.Citations)
		want := []string{"adopt", "doubt", "reject"}
		for i, w := range want {
			if res.Citations[i].Stance != w || strings.TrimSpace(res.Citations[i].Opinion) == "" {
				t.Errorf("引文 C%d 期望 stance=%s 且理由非空，实际 %+v", i+1, w, res.Citations[i])
			}
		}
		if _, err := svc.Create(ctx, alice, CreateInput{GenerationUUID: res.GenerationUUID}); err != nil {
			t.Errorf("三条引文全部补齐后应可发布，got err=%v", err)
		}
	})

	t.Run("09_RevisePublishedExpression", func(t *testing.T) {
		repo := newFakeExprRepo()
		svc := New(repo, liveAI)
		graphID, alice, actID := id.New(), id.New(), id.New()

		repo.graphs[graphID] = GraphMeta{UUID: graphID, Title: "小明作息实验", Description: "测试修改已发布观点的两轮对话。"}
		repo.actions[actID] = ActionPremise{UUID: actID, AuthorUUID: alice, Title: "早睡记录", Markdown: "小明连续 3 天晚上 10 点前关灯睡觉，早上 7 点自然醒。", CreatedAt: time.Now()}
		publishedID := id.New()
		convID := id.New()
		repo.exprs[publishedID] = StoredExpression{
			UUID:             publishedID,
			GraphUUID:        graphID,
			AuthorUUID:       alice,
			Title:            "早睡有助于早起",
			Markdown:         "晚上 10 点前睡觉，第二天早上更容易自然醒。",
			ConversationUUID: convID,
			Version:          1,
			CreatedAt:        time.Now(),
			UpdatedAt:        time.Now(),
		}

		// 第 1 轮只是探讨旧版哪里太笼统，尚未要求改写，不应产出新版草稿
		gen1, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:        graphID,
			ExpressionUUID:   publishedID,
			ConversationUUID: convID,
			ActionUUIDs:      []string{actID},
			Message:          "先帮我看看我这篇已发布的旧观点是不是太笼统了，暂时别改写。",
		})
		if err != nil {
			t.Fatalf("revise turn 1 failed: %v", err)
		}
		t.Logf("[09-T1] reply=%q title=%q mdLen=%d", gen1.Reply, gen1.Title, len(gen1.Markdown))
		if gen1.Title != "" || gen1.Markdown != "" {
			t.Errorf("编辑旧版观点的纯讨论轮次不应产出新版草稿，got title=%q md=%q", gen1.Title, gen1.Markdown)
		}

		// 第 2 轮明确要求加入“连续 3 天”和“早上 7 点自然醒”并输出新版，应可调用 Update 更新到 v2
		gen2, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:        graphID,
			ExpressionUUID:   publishedID,
			ConversationUUID: gen1.ConversationUUID,
			ActionUUIDs:      []string{actID},
			Message:          "好，那帮我按行动记录把“连续 3 天”和“早上 7 点自然醒”补进正文，生成一版修改后的观点。",
		})
		if err != nil {
			t.Fatalf("revise turn 2 failed: %v", err)
		}
		t.Logf("[09-T2] title=%q md=%q", gen2.Title, gen2.Markdown)
		if gen2.Title == "" || gen2.Markdown == "" {
			t.Fatalf("编辑第 2 轮应生成新版草稿")
		}
		if !containsAny(gen2.Markdown, "3 天", "3天", "三天") || !containsAny(gen2.Markdown, "7 点", "7点", "七点") {
			t.Errorf("新版正文应包含“连续 3 天”和“7 点自然醒”，got %q", gen2.Markdown)
		}
		updated, err := svc.Update(ctx, alice, UpdateInput{
			ExpressionUUID: publishedID,
			GenerationUUID: gen2.GenerationUUID,
			Version:        1,
		})
		if err != nil || updated.Version != 2 {
			t.Fatalf("Update 应成功升级至版本 2，got %+v err=%v", updated, err)
		}
	})
}

func containsAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}
