package generation

import (
	"context"
	"strings"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/application/action"
)

type reviewProvider struct {
	content string
	calls   int
	prompt  string
}

func (p *reviewProvider) Model() string { return "review-test" }

func (p *reviewProvider) Complete(_ context.Context, messages []Message) (Completion, error) {
	p.calls++
	for _, message := range messages {
		p.prompt += message.Content
	}
	return Completion{Content: p.content}, nil
}

func TestReviewActionAgreementsUsesFocusedReview(t *testing.T) {
	provider := &reviewProvider{content: `{"reviews":[{"sourceUuid":"source","complies":true}]}`}
	service := &Service{analysisProvider: provider}
	sources := []action.GenerationSource{{
		NodeID:         "source",
		ExpressionText: "我在意判断球路和力度",
		AgreementText:  "请给出换项目后判断球路和力度的具体做法和结果",
	}}
	objective := "我周五打保龄球，先看油区，第一球找线路，第二球调整力度，三局从110分到135分。"
	reviews := service.reviewActionAgreements(context.Background(), sources, objective, nil)
	if provider.calls != 1 || !strings.Contains(provider.prompt, "本次行动") || !strings.Contains(provider.prompt, "同义") {
		t.Fatalf("独立核对没有使用本次行动和判断规则: %+v", provider)
	}
	if len(reviews) != 1 || reviews[0].Complies == nil || !*reviews[0].Complies {
		t.Fatalf("具体回应没有被判为满足: %+v", reviews)
	}
}

func TestReviewActionAgreementsFallsBackWhenProviderFails(t *testing.T) {
	provider := &reviewProvider{content: "not-json"}
	service := &Service{analysisProvider: provider}
	fallback := []action.SourceAssessment{{SourceID: "source", Provided: true}}
	reviews := service.reviewActionAgreements(context.Background(), []action.GenerationSource{{
		NodeID: "source", AgreementText: "约定",
	}}, "实际做法", fallback)
	if len(reviews) != 1 || reviews[0].SourceID != "source" {
		t.Fatalf("核对失败时没有保留原结果: %+v", reviews)
	}
}

func TestReviewActionAgreementsKeepsSourcesWithoutAgreement(t *testing.T) {
	provider := &reviewProvider{content: `{"reviews":[{"sourceUuid":"source","complies":true}]}`}
	service := &Service{analysisProvider: provider}
	fallback := []action.SourceAssessment{{SourceID: "other", Provided: true}}
	reviews := service.reviewActionAgreements(context.Background(), []action.GenerationSource{
		{NodeID: "source", AgreementText: "约定"},
		{NodeID: "other"},
	}, "实际做法", fallback)
	if len(reviews) != 2 || reviews[0].SourceID != "other" || reviews[1].SourceID != "source" {
		t.Fatalf("没有约定的来源被丢弃: %+v", reviews)
	}
}

func TestReviewActionAgreementsSkipsWhenNoAgreement(t *testing.T) {
	provider := &reviewProvider{content: `{"reviews":[]}`}
	service := &Service{analysisProvider: provider}
	reviews := service.reviewActionAgreements(context.Background(), []action.GenerationSource{{NodeID: "source"}}, "实际做法", nil)
	if provider.calls != 0 || reviews != nil {
		t.Fatal("无约定来源不应额外调用模型")
	}
}
