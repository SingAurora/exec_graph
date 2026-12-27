package mcp

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	appmcp "github.com/singaurora/exec-graph/backend/internal/application/mcp"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

type stubTokenRepo struct {
	tokens map[string]appmcp.StoredToken
}

func (s *stubTokenRepo) FindLatestActiveByUser(_ context.Context, userUUID string) (*appmcp.StoredToken, error) {
	for _, t := range s.tokens {
		if t.UserUUID == userUUID && t.RevokedAt == nil {
			copyTok := t
			return &copyTok, nil
		}
	}
	return nil, nil
}
func (s *stubTokenRepo) ReplaceActive(_ context.Context, userUUID string, tok appmcp.StoredToken, now time.Time) (appmcp.StoredToken, error) {
	for k, t := range s.tokens {
		if t.UserUUID == userUUID && t.RevokedAt == nil {
			t.RevokedAt = &now
			s.tokens[k] = t
		}
	}
	s.tokens[tok.UUID] = tok
	return tok, nil
}
func (s *stubTokenRepo) FindActorByTokenHash(_ context.Context, hash string) (appmcp.AuthenticatedActor, error) {
	for _, t := range s.tokens {
		if t.TokenHash == hash && t.RevokedAt == nil {
			return appmcp.AuthenticatedActor{
				Actor:     identity.Actor{UserID: t.UserUUID, AuthVersion: 1},
				TokenUUID: t.UUID,
			}, nil
		}
	}
	return appmcp.AuthenticatedActor{}, fault.New(fault.Unauthenticated, "invalid")
}
func (s *stubTokenRepo) TouchLastUsed(_ context.Context, _ string, _ time.Time) error { return nil }

func TestMCPProtocolInitializeAndToolsList(t *testing.T) {
	gin.SetMode(gin.TestMode)
	repo := &stubTokenRepo{tokens: map[string]appmcp.StoredToken{}}
	tokSvc := appmcp.NewTokenService(repo)
	actor := identity.Actor{UserID: id.New(), AuthVersion: 1}
	created, err := tokSvc.GetOrCreate(context.Background(), actor)
	if err != nil {
		t.Fatal(err)
	}

	h := New(tokSvc, nil, nil, nil, nil, nil, nil, nil, nil, nil, nil)
	r := gin.New()
	r.Any("/mcp", h.ServeMCP)

	// 1. 未认证应返回 401
	reqUnauth := httptest.NewRequest(http.MethodPost, "/mcp", bytes.NewBufferString(`{"jsonrpc":"2.0","id":1,"method":"initialize"}`))
	recUnauth := httptest.NewRecorder()
	r.ServeHTTP(recUnauth, reqUnauth)
	if recUnauth.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401, got %d", recUnauth.Code)
	}

	// 2. initialize 成功
	reqInit := httptest.NewRequest(http.MethodPost, "/mcp", bytes.NewBufferString(`{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26"}}`))
	reqInit.Header.Set("Authorization", "Bearer "+created.Value)
	recInit := httptest.NewRecorder()
	r.ServeHTTP(recInit, reqInit)
	if recInit.Code != http.StatusOK {
		t.Fatalf("expected 200 on initialize, got %d: %s", recInit.Code, recInit.Body.String())
	}
	if !bytes.Contains(recInit.Body.Bytes(), []byte("可以交流")) {
		t.Fatalf("expected initialize instructions to emphasize user-to-user exchange analysis: %s", recInit.Body.String())
	}

	// 3. tools/list 包含核心读写工具与图片直传工具
	reqList := httptest.NewRequest(http.MethodPost, "/mcp", bytes.NewBufferString(`{"jsonrpc":"2.0","id":2,"method":"tools/list"}`))
	reqList.Header.Set("Authorization", "Bearer "+created.Value)
	recList := httptest.NewRecorder()
	r.ServeHTTP(recList, reqList)
	if recList.Code != http.StatusOK {
		t.Fatalf("expected 200 on tools/list, got %d", recList.Code)
	}
	var parsed struct {
		Result struct {
			Tools []struct {
				Name string `json:"name"`
			} `json:"tools"`
		} `json:"result"`
	}
	if err := json.Unmarshal(recList.Body.Bytes(), &parsed); err != nil {
		t.Fatal(err)
	}
	names := map[string]bool{}
	for _, tool := range parsed.Result.Tools {
		names[tool.Name] = true
	}
	for _, want := range []string{
		"save_action_draft",
		"create_image_upload",
		"save_expression_draft",
		"list_mcp_drafts",
		"get_mcp_draft",
		"get_problem_detail",
		"search_expressions",
		"search_users",
		"get_user_profile",
		"list_following_feed",
	} {
		if !names[want] {
			t.Fatalf("missing expected MCP tool %q", want)
		}
	}

	// 4. create_image_upload 返回可校验的短效上传凭证
	reqUpload := httptest.NewRequest(http.MethodPost, "/mcp", bytes.NewBufferString(`{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"create_image_upload","arguments":{"filename":"genshin.jpg"}}}`))
	reqUpload.Header.Set("Authorization", "Bearer "+created.Value)
	recUpload := httptest.NewRecorder()
	r.ServeHTTP(recUpload, reqUpload)
	if recUpload.Code != http.StatusOK {
		t.Fatalf("expected 200 on create_image_upload, got %d: %s", recUpload.Code, recUpload.Body.String())
	}
	if !bytes.Contains(recUpload.Body.Bytes(), []byte("X-MCP-Upload-Ticket")) {
		t.Fatalf("expected X-MCP-Upload-Ticket in response: %s", recUpload.Body.String())
	}
}
