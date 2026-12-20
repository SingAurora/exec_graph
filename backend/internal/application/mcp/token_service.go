// Package mcp 管理外部 AI 客户端的个人访问令牌（PAT）与短效图片直传凭证。
package mcp

import (
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"strings"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

const (
	tokenPrefixTag   = "eg_mcp_"
	defaultTokenName = "默认令牌"
)

// TokenView 是当前登录用户唯一有效 MCP 访问令牌的展示视图。
type TokenView struct {
	UUID        string `json:"uuid"`
	TokenPrefix string `json:"tokenPrefix"`
	Value       string `json:"value"`
	LastUsedAt  string `json:"lastUsedAt,omitempty"`
	CreatedAt   string `json:"createdAt"`
}

// StoredToken 表示持久层令牌记录。
type StoredToken struct {
	UUID        string
	UserUUID    string
	Name        string
	TokenPrefix string
	TokenValue  string
	TokenHash   string
	LastUsedAt  *time.Time
	RevokedAt   *time.Time
	CreatedAt   time.Time
}

// AuthenticatedActor 表示令牌校验通过后的活跃账号。
type AuthenticatedActor struct {
	Actor     identity.Actor
	TokenUUID string
}

// TokenRepository 定义 MCP 令牌持久化契约。
type TokenRepository interface {
	FindLatestActiveByUser(ctx context.Context, userUUID string) (*StoredToken, error)
	ReplaceActive(ctx context.Context, userUUID string, token StoredToken, now time.Time) (StoredToken, error)
	FindActorByTokenHash(ctx context.Context, tokenHash string) (AuthenticatedActor, error)
	TouchLastUsed(ctx context.Context, tokenUUID string, now time.Time) error
}

// TokenService 实现单账号 MCP 令牌获取、重置、校验与图片直传短效凭证签发。
type TokenService struct {
	repo         TokenRepository
	ticketSecret []byte
}

// NewTokenService 创建 MCP 令牌服务。
func NewTokenService(repo TokenRepository) *TokenService {
	secret := make([]byte, 32)
	_, _ = rand.Read(secret)
	return &TokenService{repo: repo, ticketSecret: secret}
}

// GetOrCreate 读取当前登录用户唯一有效的 MCP 令牌；若尚未签发则自动创建一枚。
func (s *TokenService) GetOrCreate(ctx context.Context, actor identity.Actor) (TokenView, error) {
	if !id.Valid(actor.UserID) {
		return TokenView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	existing, err := s.repo.FindLatestActiveByUser(ctx, actor.UserID)
	if err != nil {
		return TokenView{}, err
	}
	if existing != nil {
		return toTokenView(*existing), nil
	}
	return s.issueNewToken(ctx, actor.UserID)
}

// Reset 吊销当前登录用户原有 MCP 令牌并重新签发一枚新令牌。
func (s *TokenService) Reset(ctx context.Context, actor identity.Actor) (TokenView, error) {
	if !id.Valid(actor.UserID) {
		return TokenView{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	return s.issueNewToken(ctx, actor.UserID)
}

func (s *TokenService) issueNewToken(ctx context.Context, userUUID string) (TokenView, error) {
	rawBytes := make([]byte, 24)
	if _, err := rand.Read(rawBytes); err != nil {
		return TokenView{}, fault.New(fault.Internal, "无法生成安全令牌")
	}
	plain := tokenPrefixTag + hex.EncodeToString(rawBytes)
	now := timezone.InChina(time.Now())
	created, err := s.repo.ReplaceActive(ctx, userUUID, StoredToken{
		UUID:        id.New(),
		UserUUID:    userUUID,
		Name:        defaultTokenName,
		TokenPrefix: plain[:15],
		TokenValue:  plain,
		TokenHash:   hashToken(plain),
		CreatedAt:   now,
	}, now)
	if err != nil {
		return TokenView{}, err
	}
	return toTokenView(created), nil
}

// Authenticate 校验外部 MCP 客户端携带的 Bearer 令牌并返回活跃身份。
func (s *TokenService) Authenticate(ctx context.Context, rawToken string) (identity.Actor, error) {
	token := strings.TrimSpace(rawToken)
	if !strings.HasPrefix(token, tokenPrefixTag) || len(token) < len(tokenPrefixTag)+32 {
		return identity.Actor{}, fault.New(fault.Unauthenticated, "MCP 访问令牌无效或已失效")
	}
	matched, err := s.repo.FindActorByTokenHash(ctx, hashToken(token))
	if err != nil {
		return identity.Actor{}, err
	}
	_ = s.repo.TouchLastUsed(ctx, matched.TokenUUID, timezone.InChina(time.Now()))
	return matched.Actor, nil
}

type uploadTicketPayload struct {
	UserID      string `json:"u"`
	AuthVersion uint32 `json:"v"`
	ExpiresUnix int64  `json:"e"`
}

// IssueUploadTicket 为已通过 MCP 认证的用户签发短效图片直传凭证（避免直传响应回显长期 PAT）。
func (s *TokenService) IssueUploadTicket(actor identity.Actor) (string, time.Time, error) {
	exp := time.Now().UTC().Add(constants.MCPUploadTicketTTL)
	raw, err := json.Marshal(uploadTicketPayload{
		UserID:      actor.UserID,
		AuthVersion: actor.AuthVersion,
		ExpiresUnix: exp.Unix(),
	})
	if err != nil {
		return "", time.Time{}, err
	}
	encoded := base64.RawURLEncoding.EncodeToString(raw)
	sig := s.signTicket(encoded)
	return encoded + "." + sig, exp, nil
}

// VerifyUploadTicket 校验短效图片直传凭证并返回提交者身份。
func (s *TokenService) VerifyUploadTicket(ticket string) (identity.Actor, error) {
	parts := strings.Split(strings.TrimSpace(ticket), ".")
	if len(parts) != 2 || parts[0] == "" || parts[1] == "" {
		return identity.Actor{}, fault.New(fault.Unauthenticated, "图片上传凭证无效")
	}
	expected := s.signTicket(parts[0])
	if !hmac.Equal([]byte(parts[1]), []byte(expected)) {
		return identity.Actor{}, fault.New(fault.Unauthenticated, "图片上传凭证校验失败")
	}
	raw, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return identity.Actor{}, fault.New(fault.Unauthenticated, "图片上传凭证格式损坏")
	}
	var payload uploadTicketPayload
	if err := json.Unmarshal(raw, &payload); err != nil {
		return identity.Actor{}, fault.New(fault.Unauthenticated, "图片上传凭证解析失败")
	}
	if !id.Valid(payload.UserID) || time.Now().UTC().Unix() > payload.ExpiresUnix {
		return identity.Actor{}, fault.New(fault.Unauthenticated, "图片上传凭证已过期，请重新申请")
	}
	return identity.Actor{UserID: payload.UserID, AuthVersion: payload.AuthVersion}, nil
}

func (s *TokenService) signTicket(payload string) string {
	mac := hmac.New(sha256.New, s.ticketSecret)
	_, _ = mac.Write([]byte(payload))
	return base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
}

func hashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func toTokenView(row StoredToken) TokenView {
	out := TokenView{
		UUID:        row.UUID,
		TokenPrefix: row.TokenPrefix,
		Value:       row.TokenValue,
		CreatedAt:   timezone.InChina(row.CreatedAt).Format(time.RFC3339),
	}
	if row.LastUsedAt != nil {
		out.LastUsedAt = timezone.InChina(*row.LastUsedAt).Format(time.RFC3339)
	}
	return out
}
