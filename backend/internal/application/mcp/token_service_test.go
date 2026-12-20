package mcp

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

type fakeTokenRepo struct {
	tokens map[string]StoredToken
}

func newFakeTokenRepo() *fakeTokenRepo {
	return &fakeTokenRepo{tokens: map[string]StoredToken{}}
}

func (f *fakeTokenRepo) FindLatestActiveByUser(_ context.Context, userUUID string) (*StoredToken, error) {
	var latest *StoredToken
	for _, t := range f.tokens {
		if t.UserUUID == userUUID && t.RevokedAt == nil {
			copyTok := t
			if latest == nil || copyTok.CreatedAt.After(latest.CreatedAt) {
				latest = &copyTok
			}
		}
	}
	return latest, nil
}

func (f *fakeTokenRepo) ReplaceActive(_ context.Context, userUUID string, token StoredToken, now time.Time) (StoredToken, error) {
	for k, t := range f.tokens {
		if t.UserUUID == userUUID && t.RevokedAt == nil {
			t.RevokedAt = &now
			f.tokens[k] = t
		}
	}
	f.tokens[token.UUID] = token
	return token, nil
}

func (f *fakeTokenRepo) FindActorByTokenHash(_ context.Context, tokenHash string) (AuthenticatedActor, error) {
	for _, t := range f.tokens {
		if t.TokenHash == tokenHash && t.RevokedAt == nil {
			return AuthenticatedActor{
				Actor:     identity.Actor{UserID: t.UserUUID, AuthVersion: 2},
				TokenUUID: t.UUID,
			}, nil
		}
	}
	return AuthenticatedActor{}, fault.New(fault.Unauthenticated, "无效令牌")
}

func (f *fakeTokenRepo) TouchLastUsed(_ context.Context, tokenUUID string, now time.Time) error {
	if t, ok := f.tokens[tokenUUID]; ok {
		t.LastUsedAt = &now
		f.tokens[tokenUUID] = t
	}
	return nil
}

func TestTokenLifecycleAndUploadTicket(t *testing.T) {
	repo := newFakeTokenRepo()
	svc := NewTokenService(repo)
	actor := identity.Actor{UserID: id.New(), AuthVersion: 2}
	ctx := context.Background()

	first, err := svc.GetOrCreate(ctx, actor)
	if err != nil {
		t.Fatalf("get or create token failed: %v", err)
	}
	if !strings.HasPrefix(first.Value, "eg_mcp_") {
		t.Fatalf("unexpected token format: %s", first.Value)
	}

	// 再次读取返回同一枚有效令牌，不会重复签发
	again, err := svc.GetOrCreate(ctx, actor)
	if err != nil {
		t.Fatalf("second get or create failed: %v", err)
	}
	if again.UUID != first.UUID || again.Value != first.Value {
		t.Fatalf("expected same active token, got %+v vs %+v", again, first)
	}

	authed, err := svc.Authenticate(ctx, first.Value)
	if err != nil || authed.UserID != actor.UserID {
		t.Fatalf("authenticate failed: actor=%+v err=%v", authed, err)
	}

	ticket, _, err := svc.IssueUploadTicket(authed)
	if err != nil {
		t.Fatalf("issue ticket failed: %v", err)
	}
	verified, err := svc.VerifyUploadTicket(ticket)
	if err != nil || verified.UserID != actor.UserID {
		t.Fatalf("verify ticket failed: verified=%+v err=%v", verified, err)
	}
	if _, err := svc.VerifyUploadTicket(ticket + "tampered"); err == nil {
		t.Fatalf("expected tampered upload ticket to fail")
	}

	// 重置令牌后，旧令牌失效、新令牌生效
	reset, err := svc.Reset(ctx, actor)
	if err != nil {
		t.Fatalf("reset failed: %v", err)
	}
	if reset.UUID == first.UUID || reset.Value == first.Value {
		t.Fatalf("expected new token after reset")
	}
	if _, err := svc.Authenticate(ctx, first.Value); err == nil {
		t.Fatalf("expected old token to be rejected after reset")
	}
	if authedNew, err := svc.Authenticate(ctx, reset.Value); err != nil || authedNew.UserID != actor.UserID {
		t.Fatalf("expected new token to authenticate, got actor=%+v err=%v", authedNew, err)
	}
}
