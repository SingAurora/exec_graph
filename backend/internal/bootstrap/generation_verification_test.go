package bootstrap

import (
	"testing"

	app "github.com/singaurora/exec-graph/backend/internal/application/generation"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

func TestFirstActionGenerationDoesNotRunAutomaticVerification(t *testing.T) {
	provider := &recordedProvider{}
	s := writeFixtureDependencies(t, nil, provider)
	jo := s.as(t, id.Demo("user", "jo"))
	input := generationInput(jo.graph(t).ID)
	accepted := decode[app.View](t, jo.call(t, "POST", "ai/generate", input, 200, id.New()))
	var row model.AIGeneration
	mustDB(t, s.deps.DB.Where("uuid = ?", accepted.GenerationID).Take(&row))
	if accepted.Status != "succeeded" || len(provider.requests) != 1 || row.PromptVersion != app.PromptVersion || row.InputTokens == nil || *row.InputTokens != 100 || row.OutputTokens == nil || *row.OutputTokens != 80 {
		t.Fatalf("首次行动不应自动核验: result=%+v calls=%d row=%+v", accepted, len(provider.requests), row)
	}
	jo.publish(t, *accepted.CreateAction)
}

func TestChatAlwaysGeneratesWithoutVerification(t *testing.T) {
	provider := &recordedProvider{}
	s := writeFixtureDependencies(t, nil, provider)
	jo := s.as(t, id.Demo("user", "jo"))
	accepted := decode[app.View](t, jo.call(t, "POST", "ai/generate", generationInput(jo.graph(t).ID), 200, id.New()))
	input := app.ChatInput{GenerateInput: generationInput(jo.graph(t).ID), GenerationID: accepted.GenerationID}
	input.Messages = []string{"补充一点过程"}
	result := decode[app.ChatView](t, jo.call(t, "POST", "ai/chat", input, 200, id.New()))
	if result.Kind != "generation" || result.Generation == nil {
		t.Fatalf("对话应继续生成草稿，而不是核验: %+v", result)
	}
	if len(provider.requests) != 2 {
		t.Fatalf("期望首次生成和对话生成各一次，实际 %d", len(provider.requests))
	}
}
