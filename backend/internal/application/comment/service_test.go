package comment

import (
	"context"
	"strings"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
)

func TestCreateValidatesCommentBody(t *testing.T) {
	service := New(nil)
	actor := identity.Actor{UserID: "11111111-1111-4111-8111-111111111111"}
	base := CreateInput{ExpressionNodeUUID: "22222222-2222-4222-8222-222222222222"}
	for _, body := range []string{"", "   ", strings.Repeat("字", 501)} {
		if _, err := service.Create(context.Background(), actor, CreateInput{ExpressionNodeUUID: base.ExpressionNodeUUID, Body: body}); err == nil {
			t.Fatalf("非法评论应被拒绝: %q", body)
		}
	}
}

func TestDeleteRequiresCommentUUID(t *testing.T) {
	if err := New(nil).Delete(context.Background(), identity.Actor{}, DeleteInput{}); err == nil {
		t.Fatal("缺少评论标识应被拒绝")
	}
}

type fakeStore struct {
	listNode   string
	listPage   int
	listSize   int
	listActor  string
	created    CreateInput
	deleteUser string
	deleteUUID string
}

func (s *fakeStore) List(_ context.Context, nodeID string, page, size int, actorID string) (Page, error) {
	s.listNode, s.listPage, s.listSize, s.listActor = nodeID, page, size, actorID
	return Page{Page: page, PageSize: size}, nil
}

func (s *fakeStore) Create(_ context.Context, _ identity.Actor, input CreateInput) (CommentView, error) {
	s.created = input
	return CommentView{Body: input.Body}, nil
}

func (s *fakeStore) Delete(_ context.Context, userID, uuid string) error {
	s.deleteUser, s.deleteUUID = userID, uuid
	return nil
}

func TestListNormalizesPagination(t *testing.T) {
	store := &fakeStore{}
	service := New(store)
	node := "11111111-1111-4111-8111-111111111111"
	if _, err := service.List(context.Background(), "", ListInput{ExpressionNodeUUID: node, Page: 0, PageSize: 100}); err != nil {
		t.Fatal(err)
	}
	if store.listPage != 1 || store.listSize != 20 || store.listNode != node {
		t.Fatalf("评论分页未归一化: %+v", store)
	}
}

func TestCreateTrimsAndForwardsBody(t *testing.T) {
	store := &fakeStore{}
	service := New(store)
	node := "11111111-1111-4111-8111-111111111111"
	if _, err := service.Create(context.Background(), identity.Actor{UserID: "user"}, CreateInput{ExpressionNodeUUID: node, Body: "  写点什么  "}); err != nil {
		t.Fatal(err)
	}
	if store.created.Body != "写点什么" {
		t.Fatalf("评论正文未去首尾空白: %q", store.created.Body)
	}
}

func TestDeletePassesAuthenticatedUser(t *testing.T) {
	store := &fakeStore{}
	service := New(store)
	user := "11111111-1111-4111-8111-111111111111"
	comment := "22222222-2222-4222-8222-222222222222"
	if err := service.Delete(context.Background(), identity.Actor{UserID: user}, DeleteInput{CommentUUID: comment}); err != nil {
		t.Fatal(err)
	}
	if store.deleteUser != user || store.deleteUUID != comment {
		t.Fatalf("删除评论没有限定当前用户: %+v", store)
	}
}
