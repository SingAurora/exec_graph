package ai

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	app "github.com/singaurora/exec-graph/backend/internal/application/ai"
	"github.com/singaurora/exec-graph/backend/internal/bootstrap/config"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
)

func TestPlatformCompletionValidation(t *testing.T) {
	for _, test := range []struct {
		name, body string
		status     int
		valid      bool
	}{
		{"success", `{"choices":[{"message":{"content":"{}"},"finish_reason":"stop"}],"usage":{"prompt_tokens":12,"completion_tokens":6}}`, 200, true},
		{"upstream", `private upstream diagnostic`, 503, false},
		{"truncated", `{"choices":[{"message":{"content":"partial"},"finish_reason":"length"}]}`, 200, false},
		{"empty", `{"choices":[]}`, 200, false},
		{"invalid", `<html>bad gateway</html>`, 200, false},
		{"large", strings.Repeat("a", constants.MaxJSONBytes+1), 200, false},
	} {
		t.Run(test.name, func(t *testing.T) {
			server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if r.URL.Path != "/chat/completions" || r.Header.Get("Authorization") != "Bearer test-only" {
					t.Error("平台路径或认证未装配")
				}
				var input completionRequest
				if err := json.NewDecoder(r.Body).Decode(&input); err != nil || input.ResponseFormat == nil || input.ResponseFormat.Type != "json_object" || input.Model != "test-model" || input.Thinking.Type != "disabled" || input.MaxTokens != constants.AIOutputTokens {
					t.Error("生成配置未传递")
				}
				w.WriteHeader(test.status)
				_, _ = w.Write([]byte(test.body))
			}))
			defer server.Close()
			client, err := New(config.AI{BaseURL: server.URL, APIKey: "test-only", DraftModel: "test-model"})
			if err != nil {
				t.Fatal(err)
			}
			client.http = server.Client()
			out, err := client.Complete(context.Background(), []app.Message{{Role: "user", Content: "事实"}})
			if test.valid {
				if err != nil || out.Content != "{}" || out.InputTokens != 12 || out.OutputTokens != 6 {
					t.Fatalf("结果或用量不正确: %+v %v", out, err)
				}
			} else if err == nil || strings.Contains(err.Error(), "private upstream") || strings.Contains(err.Error(), "test-only") {
				t.Fatalf("失败被接受或泄露上游正文: %v", err)
			}
		})
	}
}

func TestActionDraftDisablesThinking(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var input completionRequest
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			t.Error(err)
		}
		if input.Model != "deepseek-flash" || input.Thinking.Type != "disabled" {
			t.Errorf("行动草稿配置错误: model=%s thinking=%s", input.Model, input.Thinking.Type)
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{}"},"finish_reason":"stop"}]}`))
	}))
	defer server.Close()
	client, err := New(config.AI{BaseURL: server.URL, APIKey: "test-only"})
	if err != nil {
		t.Fatal(err)
	}
	client.http = server.Client()
	if _, err := client.Complete(context.Background(), []app.Message{{Role: "user", Content: "行动"}}); err != nil {
		t.Fatal(err)
	}
}

func TestAnalysisClientEnablesThinking(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var input completionRequest
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			t.Error(err)
		}
		if input.Model != "deepseek-flash" || input.Thinking.Type != "enabled" {
			t.Errorf("分析客户端配置错误: model=%s thinking=%s", input.Model, input.Thinking.Type)
		}
		_, _ = w.Write([]byte(`{"choices":[{"message":{"content":"{}"},"finish_reason":"stop"}]}`))
	}))
	defer server.Close()
	client, err := NewModel(config.AI{BaseURL: server.URL, APIKey: "test-only"}, "deepseek-flash", true)
	if err != nil {
		t.Fatal(err)
	}
	client.http = server.Client()
	if _, err := client.Complete(context.Background(), []app.Message{{Role: "user", Content: "事实"}}); err != nil {
		t.Fatal(err)
	}
}

func TestCompleteWithToolsHandlesToolCallsAndReasoningContent(t *testing.T) {
	server := httptest.NewTLSServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var input completionRequest
		if err := json.NewDecoder(r.Body).Decode(&input); err != nil {
			t.Error(err)
		}
		if len(input.Tools) != 1 || input.Tools[0].Function.Name != "search_my_actions" || input.ToolChoice != "auto" {
			t.Errorf("工具声明未传递: %+v", input.Tools)
		}
		_, _ = w.Write([]byte(`{
			"choices":[{
				"message":{
					"content":"",
					"reasoning_content":"先查作者的行动记录",
					"tool_calls":[{"id":"call_1","type":"function","function":{"name":"search_my_actions","arguments":"{\"keyword\":\"番茄膏\"}"}}]
				},
				"finish_reason":"tool_calls"
			}],
			"usage":{"prompt_tokens":30,"completion_tokens":15}
		}`))
	}))
	defer server.Close()
	client, err := NewModel(config.AI{BaseURL: server.URL, APIKey: "test-only"}, "deepseek-flash", true)
	if err != nil {
		t.Fatal(err)
	}
	client.http = server.Client()
	out, err := client.CompleteWithTools(context.Background(), []app.Message{{Role: "user", Content: "找我上次番茄膏的记录"}}, []app.ToolDefinition{{
		Type: "function",
		Function: app.ToolFunction{
			Name:        "search_my_actions",
			Description: "检索当前作者的个人行动记录",
			Parameters:  map[string]any{"type": "object", "properties": map[string]any{"keyword": map[string]any{"type": "string"}}},
		},
	}})
	if err != nil {
		t.Fatalf("CompleteWithTools failed: %v", err)
	}
	if out.FinishReason != "tool_calls" || out.ReasoningContent != "先查作者的行动记录" || len(out.ToolCalls) != 1 || out.ToolCalls[0].Function.Name != "search_my_actions" {
		t.Fatalf("unexpected tool completion: %+v", out)
	}
}
