package media

import (
	"context"
	"log/slog"
	"net"
	"net/url"
	"strings"
	"time"

	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
)

// RateLimiter 定义媒体读取按主体限流的最小依赖接口。
type RateLimiter interface {
	AllowRate(ctx context.Context, scope, subject string, limit int64, window time.Duration) (bool, time.Duration, error)
}

// ReadGuard 负责图片读取端点的轻防盗链与按 IP 限流。
type ReadGuard struct {
	limiter      RateLimiter
	allowedHosts []string
	logger       *slog.Logger
}

// NewReadGuard 构造读取防护器；允许传入 nil limiter（例如纯数据库测试）。
func NewReadGuard(limiter RateLimiter, allowedOrigins []string, logger *slog.Logger) *ReadGuard {
	hosts := make([]string, 0, len(allowedOrigins))
	seen := make(map[string]bool, len(allowedOrigins))
	for _, origin := range allowedOrigins {
		origin = strings.TrimSpace(origin)
		if origin == "" || origin == "*" {
			continue
		}
		parsed, err := url.Parse(origin)
		if err != nil {
			continue
		}
		host := normalizeHost(parsed.Hostname())
		if host != "" && !seen[host] {
			seen[host] = true
			hosts = append(hosts, host)
		}
	}
	return &ReadGuard{
		limiter:      limiter,
		allowedHosts: hosts,
		logger:       logger,
	}
}

// CheckReferer 允许空 Referer、同站访问与配置白名单站点，拦截外部网站直接盗链图片。
func (g *ReadGuard) CheckReferer(referer, reqHost string) bool {
	referer = strings.TrimSpace(referer)
	if referer == "" {
		return true
	}
	parsed, err := url.Parse(referer)
	if err != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return false
	}
	refHost := normalizeHost(parsed.Hostname())
	if refHost == "" {
		return false
	}
	curHost := normalizeHost(stripPort(reqHost))
	if curHost != "" && sameSiteHost(refHost, curHost) {
		return true
	}
	if isLocalHost(refHost) && isLocalHost(curHost) {
		return true
	}
	if g != nil {
		for _, allowed := range g.allowedHosts {
			if sameSiteHost(refHost, allowed) {
				return true
			}
		}
	}
	return false
}

// CheckRate 按客户端 IP 检查分钟级和小时级图片读取频次。
func (g *ReadGuard) CheckRate(ctx context.Context, clientIP string) (time.Duration, error) {
	if g == nil || g.limiter == nil {
		return 0, nil
	}
	subject := strings.TrimSpace(clientIP)
	if subject == "" {
		subject = "unknown"
	}
	checks := []struct {
		scope  string
		limit  int64
		window time.Duration
	}{
		{scope: "media_read_min", limit: constants.MediaReadMinuteLimit, window: constants.MediaReadRateWindow},
		{scope: "media_read_hour", limit: constants.MediaReadHourLimit, window: constants.MediaReadHourWindow},
	}
	for _, item := range checks {
		allowed, retryAfter, err := g.limiter.AllowRate(ctx, item.scope, subject, item.limit, item.window)
		if err != nil {
			if g.logger != nil {
				g.logger.Warn("图片读取限流检查失败，已放行本次请求", "scope", item.scope, "error", err)
			}
			continue
		}
		if !allowed {
			return retryAfter, fault.New(fault.TooMany, "图片读取过于频繁，请稍后再试")
		}
	}
	return 0, nil
}

func stripPort(hostport string) string {
	hostport = strings.TrimSpace(hostport)
	if hostport == "" {
		return ""
	}
	if host, _, err := net.SplitHostPort(hostport); err == nil {
		return host
	}
	return strings.Trim(hostport, "[]")
}

func normalizeHost(host string) string {
	host = strings.ToLower(strings.TrimSpace(host))
	return strings.TrimSuffix(host, ".")
}

func sameSiteHost(a, b string) bool {
	if a == "" || b == "" {
		return false
	}
	if a == b {
		return true
	}
	return strings.TrimPrefix(a, "www.") == strings.TrimPrefix(b, "www.")
}

func isLocalHost(host string) bool {
	return host == "localhost" || host == "127.0.0.1" || host == "::1"
}
