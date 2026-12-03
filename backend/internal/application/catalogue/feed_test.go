package catalogue

import (
	"context"
	"errors"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type stubCatalogueRepo struct {
	Repository
	gotFeedKind    string
	gotFeedKeyword string
	gotFeedSort    string
	gotUserKeyword string
	gotUserSort    string
	feedNodeIDs    []string
	nodeContext    []ActionView
	graphs         []GraphView
	feedUsers      []FeedUserView
}

func (s *stubCatalogueRepo) FeedNodeIDs(_ context.Context, kind, keyword, sort string, _, _ int) ([]string, int, error) {
	s.gotFeedKind = kind
	s.gotFeedKeyword = keyword
	s.gotFeedSort = sort
	return s.feedNodeIDs, len(s.feedNodeIDs), nil
}

func (s *stubCatalogueRepo) FeedUsersPage(_ context.Context, keyword, sort string, _, _ int) ([]FeedUserView, int, error) {
	s.gotUserKeyword = keyword
	s.gotUserSort = sort
	return s.feedUsers, len(s.feedUsers), nil
}

func (s *stubCatalogueRepo) NodeContext(_ context.Context, _ []string) ([]ActionView, error) {
	return s.nodeContext, nil
}

func (s *stubCatalogueRepo) Graph(_ context.Context, id string) (GraphView, error) {
	for _, g := range s.graphs {
		if g.ID == id {
			return g, nil
		}
	}
	return GraphView{ID: id}, nil
}

func TestFeedForwardsSortAndOrdersItems(t *testing.T) {
	repo := &stubCatalogueRepo{
		feedNodeIDs: []string{"n-high", "n-low"},
		nodeContext: []ActionView{
			{ID: "n-low", GraphID: "g1", CitationCount: 1},
			{ID: "n-high", GraphID: "g1", CitationCount: 8},
		},
		graphs: []GraphView{{ID: "g1", Title: "图一"}},
	}
	svc := New(repo)

	out, err := svc.Feed(context.Background(), "expressions", "  番茄 出沙  ", "", 1, 20)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if repo.gotFeedKind != "expressions" || repo.gotFeedKeyword != "番茄 出沙" || repo.gotFeedSort != "recent" {
		t.Fatalf("unexpected repo args: kind=%q keyword=%q sort=%q", repo.gotFeedKind, repo.gotFeedKeyword, repo.gotFeedSort)
	}
	if len(out.Items) != 2 || out.Items[0].ID != "n-high" || out.Items[1].ID != "n-low" {
		t.Fatalf("expected items ordered by nodeIDs, got %+v", out.Items)
	}

	if _, err := svc.Feed(context.Background(), "expressions", "", "citations", 1, 20); err != nil {
		t.Fatalf("unexpected error for citations sort: %v", err)
	}
	if repo.gotFeedSort != "citations" {
		t.Fatalf("expected sort=citations, got %q", repo.gotFeedSort)
	}

	if _, err := svc.Feed(context.Background(), "expressions", "", "bogus", 1, 20); err == nil {
		t.Fatal("expected fault.Invalid for invalid sort")
	} else {
		var appErr *fault.Error
		if !errors.As(err, &appErr) || appErr.Code != fault.Invalid {
			t.Fatalf("expected fault.Invalid, got %v", err)
		}
	}
}

func TestFeedUserPageValidatesSortAndTrimsKeyword(t *testing.T) {
	repo := &stubCatalogueRepo{}
	svc := New(repo)

	if _, err := svc.FeedUserPage(context.Background(), "火候", "invalid", 1, 20); err == nil {
		t.Fatal("expected error for invalid sort")
	} else {
		var appErr *fault.Error
		if !errors.As(err, &appErr) || appErr.Code != fault.Invalid {
			t.Fatalf("expected fault.Invalid, got %v", err)
		}
	}

	emptyOut, err := svc.FeedUserPage(context.Background(), "  火候 挂汁  ", "", 1, 20)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if repo.gotUserKeyword != "火候 挂汁" || repo.gotUserSort != "citations" {
		t.Fatalf("unexpected repo args: keyword=%q sort=%q", repo.gotUserKeyword, repo.gotUserSort)
	}
	if emptyOut.Items == nil || len(emptyOut.Items) != 0 || emptyOut.HasMore {
		t.Fatalf("expected empty non-nil items with hasMore=false, got %+v", emptyOut)
	}

	repo.feedUsers = []FeedUserView{{ProfileView: ProfileView{ID: "u-1", Name: "作者甲"}, CitationCount: 5}}
	out, err := svc.FeedUserPage(context.Background(), "作者", " recent ", 1, 20)
	if err != nil {
		t.Fatalf("unexpected error for recent sort: %v", err)
	}
	if repo.gotUserSort != "recent" || len(out.Items) != 1 || out.Items[0].CitationCount != 5 {
		t.Fatalf("unexpected output: sort=%q out=%+v", repo.gotUserSort, out)
	}
}
