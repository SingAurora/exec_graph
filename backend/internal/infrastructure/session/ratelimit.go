package session

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"time"

	"github.com/redis/go-redis/v9"
)

var allowRateScript = redis.NewScript(`
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return {count, ttl}
`)

func (s *Store) rateKey(scope, subject string) string {
	digest := sha256.Sum256([]byte(scope + "\x00" + subject))
	return s.prefix + "ratelimit:" + scope + ":" + hex.EncodeToString(digest[:])
}

// AllowRate 在固定时间窗口内对指定主体计数，返回是否放行及建议重试等待时长。
func (s *Store) AllowRate(ctx context.Context, scope, subject string, limit int64, window time.Duration) (bool, time.Duration, error) {
	if limit <= 0 || window <= 0 {
		return true, 0, nil
	}
	res, err := allowRateScript.Run(ctx, s.client, []string{s.rateKey(scope, subject)}, window.Milliseconds()).Slice()
	if err != nil {
		return false, 0, err
	}
	if len(res) != 2 {
		return false, 0, fmt.Errorf("限流脚本返回值异常")
	}
	count, ok1 := res[0].(int64)
	ttlMs, ok2 := res[1].(int64)
	if !ok1 || !ok2 {
		return false, 0, fmt.Errorf("限流脚本返回类型异常")
	}
	if count > limit {
		retry := time.Duration(ttlMs) * time.Millisecond
		if retry < time.Second {
			retry = time.Second
		}
		return false, retry, nil
	}
	return true, 0, nil
}
