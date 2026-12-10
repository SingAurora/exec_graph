package problem

import (
	"context"
	"encoding/json"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/http/middleware"
)

type stubProblemStore struct{}

func (stubProblemStore) ListFollowed(context.Context, string, int, int) (app.FollowedProblemPage, error) {
	return app.FollowedProblemPage{}, nil
}

func (stubProblemStore) ListProblems(_ context.Context, _, _, _ string, page, size int) (app.ProblemPage, error) {
	return app.ProblemPage{Items: []app.ProblemView{}, Page: page, PageSize: size}, nil
}

func (stubProblemStore) ListByAuthor(_ context.Context, _, _, _ string, page, size int) (app.ProblemPage, error) {
	return app.ProblemPage{Items: []app.ProblemView{}, Page: page, PageSize: size}, nil
}

func (stubProblemStore) ListFeed(_ context.Context, _, _ string, page, size int) (app.ProblemPage, error) {
	return app.ProblemPage{Items: []app.ProblemView{}, Page: page, PageSize: size}, nil
}

func (stubProblemStore) GetProblem(_ context.Context, problemID string) (app.ProblemView, error) {
	return app.ProblemView{UUID: problemID}, nil
}

func (stubProblemStore) ListAnswers(_ context.Context, _, _ string, page, size int) (app.AnswerPage, error) {
	return app.AnswerPage{Items: []app.AnswerView{}, Page: page, PageSize: size}, nil
}

func (stubProblemStore) Within(_ context.Context, _ identity.Actor, _ func(app.Transaction) error) error {
	return nil
}

func TestHandlerPagedListEndpointsAcceptPageParams(t *testing.T) {
	gin.SetMode(gin.TestMode)
	engine := gin.New()
	engine.Use(middleware.Boundary(slog.Default()))
	h := New(app.New(stubProblemStore{}, nil), nil)
	engine.GET("/api/commands/problems/getList", h.List)
	engine.GET("/api/commands/profiles/problem/getList", h.ProfileList)
	engine.GET("/api/commands/problems/answer/getList", h.ListAnswers)

	const validID = "e157d035-de80-4d9e-90cd-25bd80fab02d"
	cases := []struct {
		name       string
		url        string
		wantStatus int
		wantCode   int
	}{
		{
			name:       "graph problems list with page, keyword and sort params",
			url:        "/api/commands/problems/getList?graphUuid=" + validID + "&keyword=番茄&sort=answers&page=1&pageSize=20",
			wantStatus: http.StatusOK,
			wantCode:   0,
		},
		{
			name:       "profile problems list with keyword, sort and page params",
			url:        "/api/commands/profiles/problem/getList?userUuid=" + validID + "&keyword=番茄&sort=latest&page=1&pageSize=50",
			wantStatus: http.StatusOK,
			wantCode:   0,
		},
		{
			name:       "profile problems list missing userUuid",
			url:        "/api/commands/profiles/problem/getList?page=1&pageSize=20",
			wantStatus: http.StatusBadRequest,
			wantCode:   10001,
		},
		{
			name:       "problem answers list with page params",
			url:        "/api/commands/problems/answer/getList?problemUuid=" + validID + "&page=1&pageSize=30",
			wantStatus: http.StatusOK,
			wantCode:   0,
		},
		{
			name:       "missing required graphUuid",
			url:        "/api/commands/problems/getList?page=1&pageSize=20",
			wantStatus: http.StatusBadRequest,
			wantCode:   10001,
		},
		{
			name:       "unknown extra query param",
			url:        "/api/commands/problems/getList?graphUuid=" + validID + "&extra=1",
			wantStatus: http.StatusBadRequest,
			wantCode:   10001,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			req := httptest.NewRequest(http.MethodGet, tc.url, nil)
			engine.ServeHTTP(rec, req)
			if rec.Code != tc.wantStatus {
				t.Fatalf("status = %d, want %d, body = %s", rec.Code, tc.wantStatus, rec.Body.String())
			}
			var payload struct {
				Code int `json:"code"`
			}
			if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
				t.Fatalf("invalid json response: %v", err)
			}
			if payload.Code != tc.wantCode {
				t.Fatalf("code = %d, want %d", payload.Code, tc.wantCode)
			}
		})
	}
}
