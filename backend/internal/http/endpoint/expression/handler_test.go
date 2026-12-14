package expression

import (
	"bytes"
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	appai "github.com/singaurora/exec-graph/backend/internal/application/ai"
	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	app "github.com/singaurora/exec-graph/backend/internal/application/expression"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/http/middleware"
)

type stubAuthRepo struct{ userUUID string }

func (r stubAuthRepo) ByEmail(context.Context, string) (identity.Account, error) {
	return identity.Account{}, nil
}
func (r stubAuthRepo) ByUUID(_ context.Context, uuid string) (identity.Account, error) {
	return identity.Account{
		View: identity.AccountView{
			ProfileView: catalogue.ProfileView{ID: uuid, Name: "测试作者"},
		},
		AuthVersion: 1,
	}, nil
}

type stubSessions struct{ userUUID string }

func (stubSessions) Put(context.Context, string, identity.SessionRecord, time.Duration) error {
	return nil
}
func (s stubSessions) Get(_ context.Context, token string) (identity.SessionRecord, bool, error) {
	if token != "valid-token" {
		return identity.SessionRecord{}, false, nil
	}
	return identity.SessionRecord{
		UserUUID:    s.userUUID,
		AuthVersion: 1,
		ExpiresAt:   time.Now().Add(time.Hour),
	}, true, nil
}
func (stubSessions) Delete(context.Context, string) error { return nil }
func (stubSessions) Allow(context.Context, string, int, time.Duration) (bool, error) {
	return true, nil
}

type stubPasswords struct{}

func (stubPasswords) Encode(s string) (string, error) { return s, nil }
func (stubPasswords) Verify(a, b string) bool         { return a == b }
func (stubPasswords) Token() string                   { return "valid-token" }

type stubExprRepo struct {
	graphUUID string
	userUUID  string
	exprUUID  string
	lastTag   string
}

func (r *stubExprRepo) FindGraphMeta(_ context.Context, graphUUID string) (app.GraphMeta, error) {
	return app.GraphMeta{UUID: graphUUID, Title: "测试引文图"}, nil
}
func (r *stubExprRepo) FindProblemByUUID(context.Context, string, string) (app.ProblemPremise, error) {
	return app.ProblemPremise{}, nil
}
func (r *stubExprRepo) FindActionsByUUIDs(context.Context, string, []string) ([]app.ActionPremise, error) {
	return nil, nil
}
func (r *stubExprRepo) FindExpressionsByUUIDs(context.Context, []string) ([]app.CitationPremise, error) {
	return nil, nil
}
func (r *stubExprRepo) HasCitationPath(context.Context, string, string) (bool, error) {
	return false, nil
}
func (r *stubExprRepo) EnsureConversation(context.Context, string, string, string, *string) (string, []app.StoredMessage, error) {
	return "11111111-1111-4111-8111-111111111111", nil, nil
}
func (r *stubExprRepo) LoadConversationMessages(context.Context, string, string, string) ([]app.StoredMessage, error) {
	return nil, nil
}
func (r *stubExprRepo) RecordGeneration(_ context.Context, p app.RecordGenerationParams) (app.StoredGeneration, []app.StoredMessage, error) {
	return app.StoredGeneration{
		UUID:              "22222222-2222-4222-8222-222222222222",
		ConversationUUID:  p.ConversationUUID,
		GraphUUID:         p.GraphUUID,
		Model:             p.Model,
		GeneratedTitle:    p.GeneratedTitle,
		GeneratedMarkdown: p.GeneratedMarkdown,
	}, []app.StoredMessage{{UUID: "33333333-3333-4333-8333-333333333333", Speaker: "ai", Body: p.AIReply}}, nil
}
func (r *stubExprRepo) FindGeneration(context.Context, string) (app.StoredGeneration, error) {
	return app.StoredGeneration{}, nil
}
func (r *stubExprRepo) FindLatestDraftGeneration(context.Context, string) (*app.StoredGeneration, error) {
	return nil, nil
}
func (r *stubExprRepo) ConfirmCreate(context.Context, app.StoredGeneration, string) (app.StoredExpression, error) {
	return app.StoredExpression{}, nil
}
func (r *stubExprRepo) ConfirmUpdate(context.Context, string, string, uint32, app.StoredGeneration) (app.StoredExpression, error) {
	return app.StoredExpression{}, nil
}
func (r *stubExprRepo) SoftDelete(context.Context, string, string) error { return nil }
func (r *stubExprRepo) FindExpressionByUUID(context.Context, string) (app.StoredExpression, error) {
	return app.StoredExpression{}, nil
}
func (r *stubExprRepo) LoadDetailExtras(context.Context, app.StoredExpression) ([]app.EvidenceActionView, []app.CitationView, []app.CitationView, []app.StoredMessage, error) {
	return nil, nil, nil, nil, nil
}
func (r *stubExprRepo) ListByGraph(_ context.Context, _, _, _, tag, _ string, _ bool, _ string, _, _ int) ([]app.StoredExpression, int64, error) {
	r.lastTag = tag
	return []app.StoredExpression{{
		UUID:       r.exprUUID,
		GraphUUID:  r.graphUUID,
		GraphTitle: "测试引文图",
		AuthorUUID: r.userUUID,
		Author:     &app.AuthorSummary{UUID: r.userUUID, Name: "测试作者"},
		Title:      "带私有标签的观点",
		Markdown:   "正文",
	}}, 1, nil
}
func (r *stubExprRepo) ListByAuthor(context.Context, string, string, string, int, int) ([]app.StoredExpression, int64, error) {
	return nil, 0, nil
}
func (r *stubExprRepo) ListHighlights(context.Context, string) ([]app.StoredExpression, error) {
	return nil, nil
}
func (r *stubExprRepo) ListFollowingExpressions(context.Context, string, int, int) ([]app.StoredExpression, int64, error) {
	return nil, 0, nil
}
func (r *stubExprRepo) ListFollowingCitations(context.Context, string, int, int) ([]app.CitationView, int64, error) {
	return nil, 0, nil
}
func (r *stubExprRepo) LoadGraphNetwork(context.Context, string) ([]app.StoredExpression, []app.CitationView, error) {
	return nil, nil, nil
}
func (r *stubExprRepo) ReplaceUserTags(context.Context, string, string, string, []string) ([]string, error) {
	return nil, nil
}
func (r *stubExprRepo) LoadUserTagsForExpressions(_ context.Context, viewerUUID string, exprUUIDs []string) (map[string][]string, error) {
	if viewerUUID != r.userUUID {
		return map[string][]string{}, nil
	}
	out := make(map[string][]string, len(exprUUIDs))
	for _, id := range exprUUIDs {
		out[id] = []string{"火候"}
	}
	return out, nil
}
func (r *stubExprRepo) ListUserTags(context.Context, string, string) ([]app.TagSummaryView, []string, error) {
	return nil, nil, nil
}

// 实现 ToolRepository 最小子集，验证 SSE 流式推送 tool_start / tool_done
func (r *stubExprRepo) SearchUserActions(context.Context, string, string, int) ([]app.ActionPremise, error) {
	return []app.ActionPremise{{UUID: "44444444-4444-4444-8444-444444444444", Title: "炒番茄记录", Markdown: "小火慢炒"}}, nil
}
func (r *stubExprRepo) SearchExpressionsForTool(context.Context, string, string, string, string, string, int) ([]app.StoredExpression, map[string][]string, error) {
	return nil, nil, nil
}
func (r *stubExprRepo) LoadGraphOverviewForTool(context.Context, string) (app.GraphOverviewSnapshot, error) {
	return app.GraphOverviewSnapshot{}, nil
}
func (r *stubExprRepo) FindPublicUserProfile(context.Context, string, string) (app.PublicUserSnapshot, error) {
	return app.PublicUserSnapshot{}, nil
}
func (r *stubExprRepo) FindCommonGround(context.Context, string, string) (app.CommonGroundSnapshot, error) {
	return app.CommonGroundSnapshot{}, nil
}

type stubToolAI struct {
	calls int
}

func (a *stubToolAI) Model() string { return "deepseek-flash" }
func (a *stubToolAI) Complete(context.Context, []appai.Message) (appai.Completion, error) {
	return appai.Completion{Content: `{"reply":"已查到你的炒番茄记录","generate":false,"title":"","markdown":"","citations":[]}`}, nil
}
func (a *stubToolAI) CompleteWithTools(_ context.Context, _ []appai.Message, _ []appai.ToolDefinition) (appai.Completion, error) {
	a.calls++
	if a.calls == 1 {
		return appai.Completion{
			ToolCalls: []appai.ToolCall{{
				ID:   "call_1",
				Type: "function",
				Function: appai.ToolCallFunction{
					Name:      "search_my_actions",
					Arguments: `{"keyword":"番茄"}`,
				},
			}},
		}, nil
	}
	return appai.Completion{
		Content: `{"reply":"已查到 1 条相关行动记录。","generate":false,"title":"","markdown":"","citations":[]}`,
	}, nil
}

func TestHandlerGenerateSSEAndFeedTagFilter(t *testing.T) {
	gin.SetMode(gin.TestMode)
	const (
		userUUID  = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
		graphUUID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
		exprUUID  = "cccccccc-cccc-4ccc-8ccc-cccccccccccc"
	)
	authSvc := identity.New(stubAuthRepo{userUUID: userUUID}, stubSessions{userUUID: userUUID}, stubPasswords{}, time.Hour, true)
	repo := &stubExprRepo{graphUUID: graphUUID, userUUID: userUUID, exprUUID: exprUUID}
	exprSvc := app.New(repo, &stubToolAI{})
	h := New(exprSvc, authSvc)

	engine := gin.New()
	engine.Use(middleware.Boundary(slog.Default()))
	engine.POST("/api/commands/expressions/chat/generate", h.Generate)
	engine.GET("/api/commands/feed/expression/getList", h.FeedList)

	// 1. 未登录请求 SSE 应在切换 SSE 头之前返回 401 标准 JSON 外壳
	unauthReq := httptest.NewRequest(http.MethodPost, "/api/commands/expressions/chat/generate", bytes.NewBufferString(`{"graphUuid":"`+graphUUID+`","message":"测试"}`))
	unauthReq.Header.Set("Content-Type", "application/json")
	unauthReq.Header.Set("Accept", "text/event-stream")
	unauthRec := httptest.NewRecorder()
	engine.ServeHTTP(unauthRec, unauthReq)
	if unauthRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for unauth SSE, got %d body=%s", unauthRec.Code, unauthRec.Body.String())
	}

	// 2. 已登录请求 SSE 应输出 text/event-stream 并包含 tool_start / tool_done / result 帧
	sseReq := httptest.NewRequest(http.MethodPost, "/api/commands/expressions/chat/generate", bytes.NewBufferString(`{"graphUuid":"`+graphUUID+`","message":"查一下我的番茄行动"}`))
	sseReq.Header.Set("Content-Type", "application/json")
	sseReq.Header.Set("Accept", "text/event-stream")
	sseReq.Header.Set("Authorization", "Bearer valid-token")
	sseRec := httptest.NewRecorder()
	engine.ServeHTTP(sseRec, sseReq)
	if sseRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for SSE, got %d body=%s", sseRec.Code, sseRec.Body.String())
	}
	if ct := sseRec.Header().Get("Content-Type"); !strings.Contains(ct, "text/event-stream") {
		t.Fatalf("expected text/event-stream Content-Type, got %q", ct)
	}
	if buf := sseRec.Header().Get("X-Accel-Buffering"); buf != "no" {
		t.Fatalf("expected X-Accel-Buffering: no, got %q", buf)
	}
	body := sseRec.Body.String()
	for _, want := range []string{"event: status\n", "event: tool_start\n", "event: tool_done\n", "event: result\n", "已查到 1 条相关行动记录"} {
		if !strings.Contains(body, want) {
			t.Fatalf("expected SSE body to contain %q, got:\n%s", want, body)
		}
	}

	// 3. 发现页访客传私有标签应返回 401
	guestFeedReq := httptest.NewRequest(http.MethodGet, "/api/commands/feed/expression/getList?tag=火候", nil)
	guestFeedRec := httptest.NewRecorder()
	engine.ServeHTTP(guestFeedRec, guestFeedReq)
	if guestFeedRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 for guest tag filter, got %d", guestFeedRec.Code)
	}

	// 4. 发现页已登录用户传私有标签应返回 200 并回显 myTags
	authFeedReq := httptest.NewRequest(http.MethodGet, "/api/commands/feed/expression/getList?tag=火候", nil)
	authFeedReq.Header.Set("Authorization", "Bearer valid-token")
	authFeedRec := httptest.NewRecorder()
	engine.ServeHTTP(authFeedRec, authFeedReq)
	if authFeedRec.Code != http.StatusOK {
		t.Fatalf("expected 200 for auth feed tag filter, got %d body=%s", authFeedRec.Code, authFeedRec.Body.String())
	}
	if repo.lastTag != "火候" {
		t.Fatalf("expected repo to receive tag 火候, got %q", repo.lastTag)
	}
	var env struct {
		Code int `json:"code"`
		Data struct {
			Items []struct {
				MyTags []string `json:"myTags"`
			} `json:"items"`
		} `json:"data"`
	}
	if err := json.Unmarshal(authFeedRec.Body.Bytes(), &env); err != nil {
		t.Fatalf("unmarshal feed response: %v", err)
	}
	if env.Code != 0 || len(env.Data.Items) != 1 || len(env.Data.Items[0].MyTags) != 1 || env.Data.Items[0].MyTags[0] != "火候" {
		t.Fatalf("expected hydrated myTags [火候], got %+v", env)
	}
}
