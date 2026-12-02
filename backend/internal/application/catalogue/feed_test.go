package catalogue

import (
	"context"
	"errors"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type stubCatalogueRepo struct {
	Repository
	gotFeedKind     string
	gotFeedKeyword  string
	gotCitKeyword   string
	gotCitStance    string
	feedNodeIDs     []string
	citationTargets []string
}

func (s *stubCatalogueRepo) FeedNodeIDs(_ context.Context, kind, keyword string, _, _ int) ([]string, int, error) {
	s.gotFeedKind = kind
	s.gotFeedKeyword = keyword
	return s.feedNodeIDs, len(s.feedNodeIDs), nil
}

func (s *stubCatalogueRepo) FeedCitationTargetIDs(_ context.Context, keyword, stance string, _, _ int) ([]string, int, error) {
	s.gotCitKeyword = keyword
	s.gotCitStance = stance
	return s.citationTargets, len(s.citationTargets), nil
}

func (s *stubCatalogueRepo) NodeContext(_ context.Context, _ []string) ([]ActionView, error) {
	return nil, nil
}

func TestFeedForwardsTrimmedKeyword(t *testing.T) {
	repo := &stubCatalogueRepo{}
	svc := New(repo)

	out, err := svc.Feed(context.Background(), "expressions", "  番茄 出沙  ", 1, 20)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if repo.gotFeedKind != "expressions" || repo.gotFeedKeyword != "番茄 出沙" {
		t.Fatalf("unexpected repo args: kind=%q keyword=%q", repo.gotFeedKind, repo.gotFeedKeyword)
	}
	if len(out.Actions) != 0 || out.Total != 0 {
		t.Fatalf("expected empty feed view, got %+v", out)
	}
}

func TestFeedCitationPageValidatesStanceAndTrimsKeyword(t *testing.T) {
	repo := &stubCatalogueRepo{}
	svc := New(repo)

	if _, err := svc.FeedCitationPage(context.Background(), "火候", "invalid", 1, 20); err == nil {
		t.Fatal("expected error for invalid stance")
	} else {
		var appErr *fault.Error
		if !errors.As(err, &appErr) || appErr.Code != fault.Invalid {
			t.Fatalf("expected fault.Invalid, got %v", err)
		}
	}

	if _, err := svc.FeedCitationPage(context.Background(), "  火候 挂汁  ", " doubt ", 1, 20); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if repo.gotCitKeyword != "火候 挂汁" || repo.gotCitStance != "doubt" {
		t.Fatalf("unexpected repo args: keyword=%q stance=%q", repo.gotCitKeyword, repo.gotCitStance)
	}
}
