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
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

const tokenPrefixTag = "eg_mcp_"

// TokenView 是向登录用户展示的令牌摘要（绝不包含明文）。
type TokenView struct {
	UUID        string `json:"uuid"`
	Name        string `json:"name"`
	TokenPrefix string `json:"tokenPrefix"`
	LastUsedAt  string `json:"lastUsedAt,omitempty"`
	CreatedAt   string `json:"createdAt"`
}

// CreateTokenInput 创建个人访问令牌请求。
type CreateTokenInput struct {
	Name string `json:"name"`
}

// CreateTokenResult 仅在创建当次返回完整明文令牌。
type CreateTokenResult struct {
	Token TokenView `json:"token"`
	Value string    `json:"value"`
}

// RevokeTokenInput 吊销个人访问令牌请求。
type RevokeTokenInput struct {
	TokenUUID string `json:"tokenUuid"`
}

// StoredToken 表示持久层令牌记录。
type StoredToken struct {
	UUID        string
	UserUUID    string
	Name        string
	TokenPrefix string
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
	CountActiveByUser(ctx context.Context, userUUID string) (int64, error)
	Create(ctx context.Context, token StoredToken) (StoredToken, error)
	ListActiveByUser(ctx context.Context, userUUID string) ([]StoredToken, error)
	Revoke(ctx context.Context, userUUID, tokenUUID string, now time.Time) error
	FindActorByTokenHash(ctx context.Context, tokenHash string) (AuthenticatedActor, error)
	TouchLastUsed(ctx context.Context, tokenUUID string, now time.Time) error
}

// TokenService 实现个人访问令牌签发、吊销、校验与图片直传短效凭证签发。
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

// Create 为当前登录用户签发一枚新的个人访问令牌。
func (s *TokenService) Create(ctx context.Context, actor identity.Actor, input CreateTokenInput) (CreateTokenResult, error) {
	if !id.Valid(actor.UserID) {
		return CreateTokenResult{}, fault.New(fault.Unauthenticated, "请先登录")
	}
	name := strings.TrimSpace(input.Name)
	if name == "" {
		name = "默认客户端"
	}
	if utf8.RuneCountInString(name) > constants.MCPTokenNameMaxRunes {
		return CreateTokenResult{}, fault.New(fault.Invalid, "令牌备注名称不能超过 40 字")
	}
	activeCount, err := s.repo.CountActiveByUser(ctx, actor.UserID)
	if err != nil {
		return CreateTokenResult{}, err
	}
	if activeCount >= constants.MCPMaxActiveTokens {
		return CreateTokenResult{}, fault.New(fault.Conflict, "有效 MCP 令牌数量已达上限，请先吊销不再使用的令牌")
	}
	rawBytes := make([]byte, 24)
	if _, err := rand.Read(rawBytes); err != nil {
		return CreateTokenResult{}, fault.New(fault.Internal, "无法生成安全令牌")
	}
	plain := tokenPrefixTag + hex.EncodeToString(rawBytes)
	hash := hashToken(plain)
	prefix := plain[:15]
	now := timezone.InChina(time.Now())
	created, err := s.repo.Create(ctx, StoredToken{
		UUID:        id.New(),
		UserUUID:    actor.UserID,
		Name:        name,
		TokenPrefix: prefix,
		TokenHash:   hash,
		CreatedAt:   now,
	})
	if err != nil {
		return CreateTokenResult{}, err
	}
	return CreateTokenResult{
		Token: toTokenView(created),
		Value: plain,
	}, nil
}

// List 读取当前登录用户所有未吊销的 MCP 令牌。
func (s *TokenService) List(ctx context.Context, actor identity.Actor) ([]TokenView, error) {
	if !id.Valid(actor.UserID) {
		return nil, fault.New(fault.Unauthenticated, "请先登录")
	}
	rows, err := s.repo.ListActiveByUser(ctx, actor.UserID)
	if err != nil {
		return nil, err
	}
	out := make([]TokenView, 0, len(rows))
	for _, row := range rows {
		out = append(out, toTokenView(row))
	}
	return out, nil
}

// Revoke 吊销当前用户的一枚令牌。
func (s *TokenService) Revoke(ctx context.Context, actor identity.Actor, input RevokeTokenInput) error {
	if !id.Valid(actor.UserID) {
		return fault.New(fault.Unauthenticated, "请先登录")
	}
	if !id.Valid(input.TokenUUID) {
		return fault.New(fault.Invalid, "令牌标识无效")
	}
	return s.repo.Revoke(ctx, actor.UserID, input.TokenUUID, timezone.InChina(time.Now()))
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
		Name:        row.Name,
		TokenPrefix: row.TokenPrefix,
		CreatedAt:   timezone.InChina(row.CreatedAt).Format(time.RFC3339),
	}
	if row.LastUsedAt != nil {
		out.LastUsedAt = timezone.InChina(*row.LastUsedAt).Format(time.RFC3339)
	}
	return out
}
