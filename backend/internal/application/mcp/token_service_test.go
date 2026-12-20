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

func (f *fakeTokenRepo) CountActiveByUser(_ context.Context, userUUID string) (int64, error) {
	var n int64
	for _, t := range f.tokens {
		if t.UserUUID == userUUID && t.RevokedAt == nil {
			n++
		}
	}
	return n, nil
}

func (f *fakeTokenRepo) Create(_ context.Context, token StoredToken) (StoredToken, error) {
	f.tokens[token.UUID] = token
	return token, nil
}

func (f *fakeTokenRepo) ListActiveByUser(_ context.Context, userUUID string) ([]StoredToken, error) {
	var out []StoredToken
	for _, t := range f.tokens {
		if t.UserUUID == userUUID && t.RevokedAt == nil {
			out = append(out, t)
		}
	}
	return out, nil
}

func (f *fakeTokenRepo) Revoke(_ context.Context, userUUID, tokenUUID string, now time.Time) error {
	t, ok := f.tokens[tokenUUID]
	if !ok || t.UserUUID != userUUID || t.RevokedAt != nil {
		return fault.New(fault.NotFound, "令牌不存在")
	}
	t.RevokedAt = &now
	f.tokens[tokenUUID] = t
	return nil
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

	created, err := svc.Create(ctx, actor, CreateTokenInput{Name: "Mac Antigravity"})
	if err != nil {
		t.Fatalf("create token failed: %v", err)
	}
	if !strings.HasPrefix(created.Value, "eg_mcp_") {
		t.Fatalf("unexpected token format: %s", created.Value)
	}
	if created.Token.Name != "Mac Antigravity" {
		t.Fatalf("unexpected token name: %s", created.Token.Name)
	}

	authed, err := svc.Authenticate(ctx, created.Value)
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

	if err := svc.Revoke(ctx, actor, RevokeTokenInput{TokenUUID: created.Token.UUID}); err != nil {
		t.Fatalf("revoke failed: %v", err)
	}
	if _, err := svc.Authenticate(ctx, created.Value); err == nil {
		t.Fatalf("expected revoked token to be rejected")
	}
}
