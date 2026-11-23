package like

import (
	"context"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type fakeStore struct {
	actor   identity.Actor
	input   SetInput
	getNode string
	getUser string
}

func (s *fakeStore) Get(_ context.Context, nodeID, actorID string) (View, error) {
	s.getNode, s.getUser = nodeID, actorID
	return View{ExpressionNodeUUID: nodeID, Liked: actorID != ""}, nil
}

func (s *fakeStore) Set(_ context.Context, actor identity.Actor, input SetInput) (View, error) {
	s.actor, s.input = actor, input
	return View{ExpressionNodeUUID: input.ExpressionNodeUUID, Liked: input.Liked, Count: 1}, nil
}

const nodeUUID = "11111111-1111-4111-8111-111111111111"
const userUUID = "22222222-2222-4222-8222-222222222222"

func TestSetForwardsAuthenticatedActor(t *testing.T) {
	store := &fakeStore{}
	service := New(store)
	actor := identity.Actor{UserID: userUUID}
	if _, err := service.Set(context.Background(), actor, SetInput{ExpressionNodeUUID: nodeUUID, Liked: true}); err != nil {
		t.Fatal(err)
	}
	if store.actor.UserID != userUUID || store.input.ExpressionNodeUUID != nodeUUID || !store.input.Liked {
		t.Fatalf("点赞参数没有限定当前用户: %+v", store)
	}
}

func TestSetRejectsInvalidNode(t *testing.T) {
	_, err := New(&fakeStore{}).Set(context.Background(), identity.Actor{UserID: userUUID}, SetInput{ExpressionNodeUUID: "bad"})
	if value, ok := err.(*fault.Error); !ok || value.Code != fault.Invalid {
		t.Fatalf("非法节点应返回参数错误: %#v", err)
	}
}

func TestGetUsesOptionalActor(t *testing.T) {
	store := &fakeStore{}
	if _, err := New(store).Get(context.Background(), "", nodeUUID); err != nil {
		t.Fatal(err)
	}
	if store.getNode != nodeUUID || store.getUser != "" {
		t.Fatalf("未登录读取参数不正确: %+v", store)
	}
}
