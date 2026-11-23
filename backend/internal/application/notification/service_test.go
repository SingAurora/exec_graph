package notification

import (
	"context"
	"testing"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

type fakeStore struct {
	listFilter    string
	listPage      int
	listSize      int
	listRecipient string
	listed        Page
	setRecipient  string
	setUUID       string
	setRead       bool
	readAll       string
}

func (s *fakeStore) List(_ context.Context, recipient, filter string, page, size int) (Page, error) {
	s.listRecipient, s.listFilter, s.listPage, s.listSize = recipient, filter, page, size
	return s.listed, nil
}

func (s *fakeStore) SetRead(_ context.Context, recipient, uuid string, read bool) error {
	s.setRecipient, s.setUUID, s.setRead = recipient, uuid, read
	return nil
}

func (s *fakeStore) ReadAll(_ context.Context, recipient string) error {
	s.readAll = recipient
	return nil
}

const validUser = "11111111-1111-4111-8111-111111111111"
const validNotification = "22222222-2222-4222-8222-222222222222"

func TestListNormalizesFilterAndPageLimits(t *testing.T) {
	store := &fakeStore{listed: Page{UnreadExpressionCount: 2, UnreadAgreementCount: 1}}
	service := New(store)
	actor := identity.Actor{UserID: validUser}
	if _, err := service.List(context.Background(), actor, "unknown", 0, 100); err != nil {
		t.Fatal(err)
	}
	if store.listRecipient != validUser || store.listFilter != "all" || store.listPage != 1 || store.listSize != 20 {
		t.Fatalf("分页或筛选未归一化: %+v", store)
	}
	if _, err := service.List(context.Background(), actor, "unread", 3, 5); err != nil {
		t.Fatal(err)
	}
	if store.listFilter != "unread" || store.listPage != 3 || store.listSize != 5 {
		t.Fatalf("正常分页参数被改写: %+v", store)
	}
}

func TestSetReadUsesAuthenticatedRecipient(t *testing.T) {
	store := &fakeStore{}
	service := New(store)
	actor := identity.Actor{UserID: validUser}
	if err := service.SetRead(context.Background(), actor, SetInput{NotificationUUID: validNotification, Read: true}); err != nil {
		t.Fatal(err)
	}
	if store.setRecipient != validUser || store.setUUID != validNotification || !store.setRead {
		t.Fatalf("已读写入参数不正确: %+v", store)
	}
}

func TestSetReadRejectsInvalidUUID(t *testing.T) {
	err := New(&fakeStore{}).SetRead(context.Background(), identity.Actor{UserID: validUser}, SetInput{NotificationUUID: "bad"})
	if err == nil {
		t.Fatal("非法通知标识应被拒绝")
	}
	if value, ok := err.(*fault.Error); !ok || value.Code != fault.Invalid {
		t.Fatalf("错误类型不正确: %#v", err)
	}
}

func TestReadAllUsesAuthenticatedRecipient(t *testing.T) {
	store := &fakeStore{}
	if err := New(store).ReadAll(context.Background(), identity.Actor{UserID: validUser}); err != nil {
		t.Fatal(err)
	}
	if store.readAll != validUser {
		t.Fatalf("全部已读没有限定当前用户: %q", store.readAll)
	}
}
