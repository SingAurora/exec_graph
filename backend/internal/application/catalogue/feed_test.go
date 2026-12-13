package catalogue

import (
	"context"
	"errors"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type stubCatalogueRepo struct {
	Repository
	gotFeedKind        string
	gotFeedKeyword     string
	gotFeedSort        string
	gotUserKeyword     string
	gotUserSort        string
	gotProfileUser     string
	gotProfileResource string
	gotProfileKeyword  string
	gotProfileSort     string
	feedNodeIDs        []string
	highlightNodeIDs   []string
	resourceNodeIDs    []string
	citationTargetIDs  []string
	nodeContext        []ActionView
	graphs             []GraphView
	feedUsers          []FeedUserView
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

func (s *stubCatalogueRepo) ProfileCitationNetwork(context.Context, string) (ProfileCitationNetworkView, error) {
	return ProfileCitationNetworkView{Peers: []ProfileCitationPeerView{}}, nil
}

func (s *stubCatalogueRepo) ProfileHighlightNodeIDs(_ context.Context, userUUID string) ([]string, error) {
	s.gotProfileUser = userUUID
	return s.highlightNodeIDs, nil
}

func (s *stubCatalogueRepo) ProfileResourceNodeIDs(_ context.Context, userUUID, resource, keyword, sort string, _, _ int) ([]string, int, error) {
	s.gotProfileUser = userUUID
	s.gotProfileResource = resource
	s.gotProfileKeyword = keyword
	s.gotProfileSort = sort
	return s.resourceNodeIDs, len(s.resourceNodeIDs), nil
}

func (s *stubCatalogueRepo) GraphsForAuthorPage(_ context.Context, userUUID, keyword, sort string, _, _ int) ([]GraphView, int, error) {
	s.gotProfileUser = userUUID
	s.gotProfileKeyword = keyword
	s.gotProfileSort = sort
	return s.graphs, len(s.graphs), nil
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
	if repo.gotFeedKind != "expressions" || repo.gotFeedKeyword != "番茄 出沙" || repo.gotFeedSort != "citations" {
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

	if _, err := svc.Feed(context.Background(), "expressions", "", "latest", 1, 20); err != nil {
		t.Fatalf("unexpected error for latest sort: %v", err)
	}
	if repo.gotFeedSort != "latest" {
		t.Fatalf("expected sort=latest, got %q", repo.gotFeedSort)
	}

	for _, invalid := range []string{"recent", "bogus"} {
		if _, err := svc.Feed(context.Background(), "expressions", "", invalid, 1, 20); err == nil {
			t.Fatalf("expected fault.Invalid for invalid sort %q", invalid)
		} else {
			var appErr *fault.Error
			if !errors.As(err, &appErr) || appErr.Code != fault.Invalid {
				t.Fatalf("expected fault.Invalid for %q, got %v", invalid, err)
			}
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

	if _, err := svc.FeedUserPage(context.Background(), "", "latest", 1, 20); err == nil {
		t.Fatal("expected fault.Invalid for removed latest sort")
	} else {
		var appErr *fault.Error
		if !errors.As(err, &appErr) || appErr.Code != fault.Invalid {
			t.Fatalf("expected fault.Invalid, got %v", err)
		}
	}
}

func TestProfileHighlightListOrdersItemsAndHandlesEmpty(t *testing.T) {
	repo := &stubCatalogueRepo{}
	svc := New(repo)

	emptyOut, err := svc.ProfileHighlightList(context.Background(), "u-1")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if emptyOut.Items == nil || emptyOut.Actions == nil || emptyOut.Graphs == nil || len(emptyOut.Items) != 0 || emptyOut.HasMore {
		t.Fatalf("expected non-nil empty highlight page, got %+v", emptyOut)
	}

	repo.highlightNodeIDs = []string{"n-2", "n-1"}
	repo.nodeContext = []ActionView{
		{ID: "n-1", GraphID: "g-1", ExpressionTitle: "第一条"},
		{ID: "n-2", GraphID: "g-2", ExpressionTitle: "第二条"},
	}
	repo.graphs = []GraphView{
		{ID: "g-1", Title: "图一"},
		{ID: "g-2", Title: "图二"},
	}
	out, err := svc.ProfileHighlightList(context.Background(), "u-1")
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(out.Items) != 2 || out.Items[0].ID != "n-2" || out.Items[1].ID != "n-1" || out.Total != 2 || out.HasMore {
		t.Fatalf("expected highlights ordered by repository positions, got %+v", out)
	}
	if len(out.Graphs) != 2 {
		t.Fatalf("expected 2 graphs loaded, got %d", len(out.Graphs))
	}
}

func TestProfileActionPageForwardsTrimmedKeyword(t *testing.T) {
	repo := &stubCatalogueRepo{
		resourceNodeIDs: []string{"n-1"},
		nodeContext:     []ActionView{{ID: "n-1", GraphID: "g-1"}},
		graphs:          []GraphView{{ID: "g-1", Title: "图一"}},
	}
	svc := New(repo)

	out, err := svc.ProfileActionPage(context.Background(), "u-1", "expression", "  番茄 沙瓤  ", "citations", 1, 10)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if repo.gotProfileUser != "u-1" || repo.gotProfileResource != "expression" || repo.gotProfileKeyword != "番茄 沙瓤" || repo.gotProfileSort != "citations" {
		t.Fatalf("unexpected repo args: user=%q resource=%q keyword=%q sort=%q", repo.gotProfileUser, repo.gotProfileResource, repo.gotProfileKeyword, repo.gotProfileSort)
	}
	if len(out.Items) != 1 || out.Items[0].ID != "n-1" {
		t.Fatalf("unexpected items: %+v", out.Items)
	}

	graphOut, err := svc.ProfileGraphPage(context.Background(), "u-1", "  番茄面  ", "", 1, 10)
	if err != nil {
		t.Fatalf("unexpected graph page error: %v", err)
	}
	if repo.gotProfileKeyword != "番茄面" || repo.gotProfileSort != "activity" || len(graphOut.Items) != 1 {
		t.Fatalf("unexpected graph page: keyword=%q sort=%q items=%+v", repo.gotProfileKeyword, repo.gotProfileSort, graphOut.Items)
	}
	if _, err := svc.ProfileGraphPage(context.Background(), "u-1", "", "participants", 1, 10); err != nil {
		t.Fatalf("unexpected error for participants sort: %v", err)
	}
	if repo.gotProfileSort != "participants" {
		t.Fatalf("expected sort=participants, got %q", repo.gotProfileSort)
	}
	if _, err := svc.ProfileGraphPage(context.Background(), "u-1", "", "invalid", 1, 10); err == nil {
		t.Fatal("expected fault.Invalid for invalid graph sort")
	} else {
		var appErr *fault.Error
		if !errors.As(err, &appErr) || appErr.Code != fault.Invalid {
			t.Fatalf("expected fault.Invalid, got %v", err)
		}
	}
}
