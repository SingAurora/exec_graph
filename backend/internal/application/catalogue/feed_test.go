package catalogue

import (
	"context"
	"errors"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type stubCatalogueRepo struct {
	Repository
	gotUserKeyword    string
	gotUserSort       string
	gotProfileUser    string
	gotProfileKeyword string
	gotProfileSort    string
	gotGraphLimit     int
	graphs            []GraphView
	feedUsers         []FeedUserView
	userGraph         FeedUserGraphView
}

func (s *stubCatalogueRepo) FeedUserGraph(_ context.Context, limit int) (FeedUserGraphView, error) {
	s.gotGraphLimit = limit
	return s.userGraph, nil
}

func (s *stubCatalogueRepo) FeedUsersPage(_ context.Context, keyword, sort string, _, _ int) ([]FeedUserView, int, error) {
	s.gotUserKeyword = keyword
	s.gotUserSort = sort
	return s.feedUsers, len(s.feedUsers), nil
}

func (s *stubCatalogueRepo) GraphsForAuthorPage(_ context.Context, userUUID, keyword, sort string, _, _ int) ([]GraphView, int, error) {
	s.gotProfileUser = userUUID
	s.gotProfileKeyword = keyword
	s.gotProfileSort = sort
	return s.graphs, len(s.graphs), nil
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

func TestProfileGraphPageValidatesSortAndTrimsKeyword(t *testing.T) {
	repo := &stubCatalogueRepo{
		graphs: []GraphView{{ID: "g-1", Title: "图一"}},
	}
	svc := New(repo)

	graphOut, err := svc.ProfileGraphPage(context.Background(), "u-1", "  番茄面  ", "", 1, 10)
	if err != nil {
		t.Fatalf("unexpected graph page error: %v", err)
	}
	if repo.gotProfileUser != "u-1" || repo.gotProfileKeyword != "番茄面" || repo.gotProfileSort != "activity" || len(graphOut.Items) != 1 {
		t.Fatalf("unexpected graph page: user=%q keyword=%q sort=%q items=%+v", repo.gotProfileUser, repo.gotProfileKeyword, repo.gotProfileSort, graphOut.Items)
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

func TestFeedUserGraphClampsLimitAndInitializesSlices(t *testing.T) {
	repo := &stubCatalogueRepo{}
	svc := New(repo)

	out, err := svc.FeedUserGraph(context.Background(), 0)
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if repo.gotGraphLimit != 30 {
		t.Fatalf("expected default limit 30, got %d", repo.gotGraphLimit)
	}
	if out.Nodes == nil || out.Edges == nil {
		t.Fatalf("expected non-nil nodes and edges slices, got %+v", out)
	}

	if _, err := svc.FeedUserGraph(context.Background(), 200); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if repo.gotGraphLimit != 40 {
		t.Fatalf("expected max clamped limit 40, got %d", repo.gotGraphLimit)
	}
}
