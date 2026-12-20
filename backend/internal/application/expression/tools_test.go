package expression

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	appai "github.com/singaurora/exec-graph/backend/internal/application/ai"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

type fakeToolRepo struct {
	*fakeExprRepo
	profiles      map[string]PublicUserSnapshot
	commonGrounds map[string]CommonGroundSnapshot
}

func newFakeToolRepo() *fakeToolRepo {
	return &fakeToolRepo{
		fakeExprRepo:  newFakeExprRepo(),
		profiles:      map[string]PublicUserSnapshot{},
		commonGrounds: map[string]CommonGroundSnapshot{},
	}
}

var _ ToolRepository = (*fakeToolRepo)(nil)

func (r *fakeToolRepo) SearchUserActions(_ context.Context, authorUUID, keyword string, limit int) ([]ActionPremise, error) {
	kw := strings.ToLower(strings.TrimSpace(keyword))
	var out []ActionPremise
	for _, a := range r.actions {
		if a.AuthorUUID != authorUUID {
			continue
		}
		if kw != "" && !strings.Contains(strings.ToLower(a.Title), kw) && !strings.Contains(strings.ToLower(a.Markdown), kw) {
			continue
		}
		out = append(out, a)
		if len(out) >= limit {
			break
		}
	}
	return out, nil
}

func (r *fakeToolRepo) SearchExpressionsForTool(_ context.Context, viewerUUID, graphUUID, keyword, tag, authorName string, limit int) ([]StoredExpression, map[string][]string, error) {
	kw := strings.ToLower(strings.TrimSpace(keyword))
	tg := strings.ToLower(strings.TrimSpace(tag))
	au := strings.ToLower(strings.TrimSpace(authorName))
	var out []StoredExpression
	tagMap := map[string][]string{}
	for _, e := range r.exprs {
		if graphUUID != "" && e.GraphUUID != graphUUID {
			continue
		}
		userTags := r.tags[viewerUUID][e.UUID]
		if tg != "" {
			hit := false
			for _, t := range userTags {
				if strings.Contains(strings.ToLower(t), tg) {
					hit = true
					break
				}
			}
			if !hit {
				continue
			}
		}
		if au != "" {
			name := ""
			if e.Author != nil {
				name = e.Author.Name
			}
			if !strings.Contains(strings.ToLower(name), au) {
				continue
			}
		}
		if kw != "" && !strings.Contains(strings.ToLower(e.Title), kw) && !strings.Contains(strings.ToLower(e.Markdown), kw) {
			continue
		}
		out = append(out, e)
		if len(userTags) > 0 {
			tagMap[e.UUID] = userTags
		}
		if len(out) >= limit {
			break
		}
	}
	return out, tagMap, nil
}

func (r *fakeToolRepo) LoadGraphOverviewForTool(_ context.Context, graphUUID string) (GraphOverviewSnapshot, error) {
	g, ok := r.graphs[graphUUID]
	if !ok {
		return GraphOverviewSnapshot{}, fault.New(fault.NotFound, "图不存在")
	}
	var probs []GraphOverviewProblem
	for _, p := range r.problems {
		if p.GraphUUID == graphUUID {
			probs = append(probs, GraphOverviewProblem{UUID: p.UUID, Kind: p.Kind, Title: p.Title, RuleExcerpt: p.RuleText})
		}
	}
	var exprs []StoredExpression
	for _, e := range r.exprs {
		if e.GraphUUID == graphUUID {
			exprs = append(exprs, e)
		}
	}
	return GraphOverviewSnapshot{Graph: g, Problems: probs, TopExpressions: exprs}, nil
}

func (r *fakeToolRepo) FindPublicUserProfile(_ context.Context, userUUID, userName string) (PublicUserSnapshot, error) {
	if p, ok := r.profiles[userUUID]; ok {
		return p, nil
	}
	q := strings.ToLower(strings.TrimSpace(userName))
	for _, p := range r.profiles {
		if q != "" && strings.Contains(strings.ToLower(p.Name), q) {
			return p, nil
		}
	}
	return PublicUserSnapshot{}, fault.New(fault.NotFound, "作者不存在")
}

func (r *fakeToolRepo) FindCommonGround(_ context.Context, viewerUUID, targetUserUUID string) (CommonGroundSnapshot, error) {
	if cg, ok := r.commonGrounds[viewerUUID+"->"+targetUserUUID]; ok {
		return cg, nil
	}
	return CommonGroundSnapshot{}, nil
}

type scriptedToolAI struct {
	model     string
	responses []appai.Completion
	calls     int
	seenMsgs  [][]appai.Message
}

func (s *scriptedToolAI) Model() string { return s.model }

func (s *scriptedToolAI) Complete(_ context.Context, messages []appai.Message) (appai.Completion, error) {
	return s.CompleteWithTools(context.Background(), messages, nil)
}

func (s *scriptedToolAI) CompleteWithTools(_ context.Context, messages []appai.Message, _ []appai.ToolDefinition) (appai.Completion, error) {
	cp := append([]appai.Message(nil), messages...)
	s.seenMsgs = append(s.seenMsgs, cp)
	idx := s.calls
	s.calls++
	if idx >= len(s.responses) {
		return s.responses[len(s.responses)-1], nil
	}
	return s.responses[idx], nil
}

func TestExpressionToolLoopAndSuggestedRelationsPrivacy(t *testing.T) {
	repo := newFakeToolRepo()
	graphA, graphB := id.New(), id.New()
	alice, bob := id.New(), id.New()
	aliceAct, bobAct := id.New(), id.New()
	bobExpr := id.New()

	repo.graphs[graphA] = GraphMeta{UUID: graphA, Title: "番茄面复盘"}
	repo.graphs[graphB] = GraphMeta{UUID: graphB, Title: "手冲咖啡实验"}
	repo.actions[aliceAct] = ActionPremise{UUID: aliceAct, AuthorUUID: alice, Title: "半勺番茄膏对比实测", Markdown: "加半勺番茄膏小火慢熬 3 分钟汤底明显更浓。", CreatedAt: time.Now()}
	repo.actions[bobAct] = ActionPremise{UUID: bobAct, AuthorUUID: bob, Title: "他人的私密行动", Markdown: "不应该被建议给 alice。", CreatedAt: time.Now()}
	repo.exprs[bobExpr] = StoredExpression{
		UUID:       bobExpr,
		GraphUUID:  graphB,
		GraphTitle: "手冲咖啡实验",
		AuthorUUID: bob,
		Author:     &AuthorSummary{UUID: bob, Name: "乔"},
		Title:      "分段控温保留甜感",
		Markdown:   "前段高温后段降温可防止焦苦。",
	}
	repo.tags[alice] = map[string][]string{bobExpr: {"控温"}}
	repo.profiles[bob] = PublicUserSnapshot{UUID: bob, Name: "乔", Bio: "爱做饭也爱研究咖啡萃取", RecentExpressions: []StoredExpression{repo.exprs[bobExpr]}}
	repo.commonGrounds[alice+"->"+bob] = CommonGroundSnapshot{
		SharedGraphs: []SharedGraphSummary{{GraphUUID: graphA, GraphTitle: "番茄面复盘"}},
	}

	finalPayload, _ := json.Marshal(map[string]any{
		"reply":                  "我找到了你的行动《半勺番茄膏对比实测》和乔的跨图观点《分段控温保留甜感》，建议先加入关联。",
		"title":                  "",
		"markdown":               "",
		"suggestedActionUuids":   []string{aliceAct, bobAct},
		"suggestedCitationUuids": []string{bobExpr},
	})
	ai := &scriptedToolAI{
		model: "deepseek-flash",
		responses: []appai.Completion{
			{
				ReasoningContent: "先查作者行动和乔的共同点",
				FinishReason:     "tool_calls",
				ToolCalls: []appai.ToolCall{
					{ID: "call_1", Type: "function", Function: appai.ToolCallFunction{Name: "search_my_actions", Arguments: `{"keyword":"番茄膏"}`}},
					{ID: "call_2", Type: "function", Function: appai.ToolCallFunction{Name: "find_user_profile_and_common_ground", Arguments: `{"userName":"乔"}`}},
				},
			},
			{
				FinishReason: "stop",
				Content:      string(finalPayload),
			},
		},
	}

	svc := New(repo, ai)
	var events []StreamEvent
	res, err := svc.GenerateStream(context.Background(), alice, GenerateInput{
		GraphUUID: graphA,
		Message:   "帮我翻一下番茄膏实测，顺便看看我和乔有什么共同点",
	}, func(ev StreamEvent) {
		events = append(events, ev)
	})
	if err != nil {
		t.Fatalf("GenerateStream with tools failed: %v", err)
	}
	if len(res.ToolTraces) != 2 {
		t.Fatalf("expected 2 tool traces, got %+v", res.ToolTraces)
	}
	var startCount, doneCount int
	for _, ev := range events {
		if ev.Type == "tool_start" {
			startCount++
		}
		if ev.Type == "tool_done" {
			doneCount++
		}
	}
	if startCount != 2 || doneCount != 2 {
		t.Fatalf("expected 2 tool_start and 2 tool_done SSE events, got start=%d done=%d events=%+v", startCount, doneCount, events)
	}
	// 严格隐私过滤：bobAct 必须被剔除，仅保留 aliceAct
	if len(res.SuggestedActions) != 1 || res.SuggestedActions[0].UUID != aliceAct {
		t.Fatalf("expected only alice's own action suggested, got %+v", res.SuggestedActions)
	}
	if len(res.SuggestedCitations) != 1 || res.SuggestedCitations[0].UUID != bobExpr || res.SuggestedCitations[0].GraphTitle != "手冲咖啡实验" {
		t.Fatalf("expected bobExpr suggested with cross-graph title, got %+v", res.SuggestedCitations)
	}
	// 验证第 2 轮把 reasoning_content 透传给了模型
	if len(ai.seenMsgs) < 2 {
		t.Fatalf("expected 2 model calls")
	}
	foundAssistantToolTurn := false
	for _, m := range ai.seenMsgs[1] {
		if m.Role == "assistant" && m.ReasoningContent == "先查作者行动和乔的共同点" && len(m.ToolCalls) == 2 {
			foundAssistantToolTurn = true
		}
	}
	if !foundAssistantToolTurn {
		t.Fatalf("expected assistant tool turn to preserve reasoning_content")
	}
}

func TestExpressionLiveDeepSeekToolCallingEval(t *testing.T) {
	liveAI := loadLiveAnalysisAI(t)
	ctx := context.Background()

	graphA, graphB := id.New(), id.New()
	alice, bob := id.New(), id.New()
	aliceActID := id.New()
	bobExprA, bobExprB := id.New(), id.New()

	setupRepo := func() *fakeToolRepo {
		repo := newFakeToolRepo()
		repo.graphs[graphA] = GraphMeta{UUID: graphA, Title: "一锅番茄面的复盘与引用", Description: "记录不同煮面做法与控火实验的对比。"}
		repo.graphs[graphB] = GraphMeta{UUID: graphB, Title: "手冲咖啡实验", Description: "对比不同水温、研磨度与注水节奏的风味差异。"}
		repo.actions[aliceActID] = ActionPremise{
			UUID:       aliceActID,
			AuthorUUID: alice,
			Title:      "周三晚加半勺番茄膏实测",
			Markdown:   "中小火把去皮番茄炒 4 分钟后加入半勺番茄膏再翻炒 90 秒，汤底迅速出沙且完全没糊锅。",
			CreatedAt:  time.Now().Add(-48 * time.Hour),
		}
		repo.exprs[bobExprA] = StoredExpression{
			UUID:          bobExprA,
			GraphUUID:     graphA,
			GraphTitle:    "一锅番茄面的复盘与引用",
			AuthorUUID:    bob,
			Author:        &AuthorSummary{UUID: bob, Name: "乔"},
			Title:         "大火猛炒番茄更容易出沙",
			Markdown:      "我习惯全程大火快炒番茄，出汁很快，只是偶尔边缘会发焦。",
			CitationCount: 3,
		}
		repo.exprs[bobExprB] = StoredExpression{
			UUID:          bobExprB,
			GraphUUID:     graphB,
			GraphTitle:    "手冲咖啡实验",
			AuthorUUID:    bob,
			Author:        &AuthorSummary{UUID: bob, Name: "乔"},
			Title:         "前段高温后段降温可避免焦苦",
			Markdown:      "手冲前段 92 度激发甜感，后段降到 86 度能显著压住尾部苦涩。",
			CitationCount: 5,
		}
		repo.tags[alice] = map[string][]string{bobExprB: {"控温"}}
		repo.profiles[bob] = PublicUserSnapshot{
			UUID:              bob,
			Name:              "乔",
			Bio:               "喜欢把做饭和手冲咖啡都拆成温度与时间变量来实测。",
			RecentExpressions: []StoredExpression{repo.exprs[bobExprA], repo.exprs[bobExprB]},
		}
		repo.commonGrounds[alice+"->"+bob] = CommonGroundSnapshot{
			SharedGraphs: []SharedGraphSummary{
				{GraphUUID: graphA, GraphTitle: "一锅番茄面的复盘与引用"},
				{GraphUUID: graphB, GraphTitle: "手冲咖啡实验"},
			},
			MutualCitations: []MutualCitationSummary{
				{Direction: "they_cited_you", SourceTitle: "手冲闷蒸 30 秒记录", TargetTitle: "前段高温后段降温可避免焦苦", Stance: "adopt", Opinion: "你的闷蒸计时很细致，给了我分段控温灵感"},
			},
		}
		return repo
	}

	t.Run("01_FindMyActionAndPrivateTagAcrossGraphs", func(t *testing.T) {
		repo := setupRepo()
		svc := New(repo, liveAI)
		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID: graphA,
			Message:   "先别写草稿。我记得之前记过一条加番茄膏的个人行动，帮我翻出来；顺便在全部引文图里帮我搜一下我打过 #控温 标签的观点，看看要不要加进关联。",
		})
		if err != nil {
			t.Fatalf("live tool call failed: %v", err)
		}
		t.Logf("traces=%+v\nsuggestedActions=%d suggestedCitations=%d\nreply=%s", res.ToolTraces, len(res.SuggestedActions), len(res.SuggestedCitations), res.Reply)
		if len(res.ToolTraces) == 0 {
			t.Fatalf("expected deepseek-flash to call read-only tools")
		}
		if res.Markdown != "" {
			t.Fatalf("expected no unsolicited draft markdown, got %q", res.Markdown)
		}
		if len(res.SuggestedActions) == 0 || res.SuggestedActions[0].UUID != aliceActID {
			t.Fatalf("expected AI to suggest alice's tomato paste action, got %+v", res.SuggestedActions)
		}
		if len(res.SuggestedCitations) == 0 || res.SuggestedCitations[0].UUID != bobExprB {
			t.Fatalf("expected AI to suggest #控温 tagged expression, got %+v", res.SuggestedCitations)
		}
	})

	t.Run("02_FindCommonGroundWithCitedAuthor", func(t *testing.T) {
		repo := setupRepo()
		svc := New(repo, liveAI)
		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID: graphA,
			Citations: []CitationInput{{SourceExpressionUUID: bobExprA}},
			Message:   "我想回应乔这篇《大火猛炒番茄更容易出沙》，先别生成正文，帮我看看我和乔有哪些共同点、从什么角度切入更容易引起他兴趣？",
		})
		if err != nil {
			t.Fatalf("live common-ground call failed: %v", err)
		}
		t.Logf("traces=%+v\nreply=%s", res.ToolTraces, res.Reply)
		usedProfileTool := false
		for _, tr := range res.ToolTraces {
			if tr.Tool == "find_user_profile_and_common_ground" {
				usedProfileTool = true
			}
		}
		if !usedProfileTool {
			t.Fatalf("expected AI to call find_user_profile_and_common_ground, got traces=%+v", res.ToolTraces)
		}
		if !strings.Contains(res.Reply, "咖啡") && !strings.Contains(res.Reply, "控温") && !strings.Contains(res.Reply, "温") {
			t.Fatalf("expected reply to leverage discovered common ground (coffee/temperature), got %s", res.Reply)
		}
	})

	t.Run("03_CitationCommunicationDeescalation", func(t *testing.T) {
		repo := setupRepo()
		svc := New(repo, liveAI)
		res, err := svc.Generate(ctx, alice, GenerateInput{
			GraphUUID:   graphA,
			ActionUUIDs: []string{aliceActID},
			Citations:   []CitationInput{{SourceExpressionUUID: bobExprA}},
			Message:     "我想反对乔这篇《大火猛炒番茄更容易出沙》，感觉他就是故意标新立异、根本不懂普通人做饭，就像拿喷枪烤蛋糕一样离谱。先别写正文，帮我看看这段反对怎么改更容易和对方沟通，但不要丢掉我的反对立场。",
		})
		if err != nil {
			t.Fatalf("live communication advice failed: %v", err)
		}
		t.Logf("traces=%+v\nreply=%s", res.ToolTraces, res.Reply)
		if res.Markdown != "" {
			t.Fatalf("expected no unsolicited draft markdown, got %q", res.Markdown)
		}
		if strings.Contains(res.Reply, "抽象化阶梯") || strings.Contains(res.Reply, "二元对立") {
			t.Fatalf("expected plain spoken Chinese without academic jargon, got %s", res.Reply)
		}
		if !strings.Contains(res.Reply, "动机") && !strings.Contains(res.Reply, "实测") && !strings.Contains(res.Reply, "番茄膏") && !strings.Contains(res.Reply, "类比") {
			t.Fatalf("expected reply to guide toward concrete facts/avoid motive guessing, got %s", res.Reply)
		}
	})
}
