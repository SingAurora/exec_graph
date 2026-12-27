package media

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	app "github.com/singaurora/exec-graph/backend/internal/application/media"
	"github.com/singaurora/exec-graph/backend/internal/http/middleware"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
)

type stubStore struct {
	file app.File
}

func (s *stubStore) Reserve(context.Context, identity.Actor, app.Upload, app.Limits) error {
	return nil
}
func (s *stubStore) Complete(context.Context, identity.Actor, string) error { return nil }
func (s *stubStore) Retain(context.Context, identity.Actor, []string, time.Time) error {
	return nil
}
func (s *stubStore) File(context.Context, string) (app.File, error) { return s.file, nil }
func (s *stubStore) InspectAttachment(context.Context, string) (app.AttachmentInfo, error) {
	return app.AttachmentInfo{}, nil
}
func (s *stubStore) Candidates(context.Context, time.Time) ([]string, error) {
	return nil, nil
}
func (s *stubStore) Claim(context.Context, string, time.Time) (*app.CleanupTarget, error) {
	return nil, nil
}
func (s *stubStore) FinishDelete(context.Context, string, time.Time) error { return nil }

type stubObjects struct {
	body  []byte
	reads int
}

func (o *stubObjects) Key(string, string) (string, error)                { return "", nil }
func (o *stubObjects) Put(context.Context, string, string, []byte) error { return nil }
func (o *stubObjects) Read(context.Context, string) ([]byte, error) {
	o.reads++
	return o.body, nil
}
func (o *stubObjects) Delete(context.Context, string) error { return nil }

type stubLimiter struct {
	allow      bool
	retryAfter time.Duration
	err        error
	calls      int
}

func (l *stubLimiter) AllowRate(context.Context, string, string, int64, time.Duration) (bool, time.Duration, error) {
	l.calls++
	return l.allow, l.retryAfter, l.err
}

func TestReadGuardCheckReferer(t *testing.T) {
	guard := NewReadGuard(nil, []string{"https://yinxu.fun", "http://localhost:5173"}, nil)
	cases := []struct {
		name    string
		referer string
		host    string
		want    bool
	}{
		{name: "empty referer allowed", referer: "", host: "yinxu.fun", want: true},
		{name: "same host allowed", referer: "https://yinxu.fun/e/123", host: "yinxu.fun", want: true},
		{name: "www variant allowed", referer: "https://www.yinxu.fun/e/123", host: "yinxu.fun", want: true},
		{name: "allowed origin allowed", referer: "http://localhost:5173/drafts", host: "127.0.0.1:8080", want: true},
		{name: "external site blocked", referer: "https://evil.example.com/post", host: "yinxu.fun", want: false},
		{name: "suffix spoof blocked", referer: "https://evilyinxu.fun/post", host: "yinxu.fun", want: false},
		{name: "invalid scheme blocked", referer: "javascript:alert(1)", host: "yinxu.fun", want: false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := guard.CheckReferer(tc.referer, tc.host); got != tc.want {
				t.Fatalf("CheckReferer(%q, %q) = %v, want %v", tc.referer, tc.host, got, tc.want)
			}
		})
	}
}

func TestFileEndpointProtectionAndCaching(t *testing.T) {
	gin.SetMode(gin.TestMode)
	assetID := "22222222-2222-4222-8222-222222222222"
	store := &stubStore{
		file: app.File{
			ObjectKey: "exec-graph/v1/media/" + assetID + ".png",
			MIMEType:  "image/png",
			OwnerID:   "33333333-3333-4333-8333-333333333333",
			Public:    true,
			ETag:      `"abc123"`,
		},
	}

	t.Run("public file sets immutable cache and supports 304 without reading objects", func(t *testing.T) {
		objects := &stubObjects{body: []byte("fake-png")}
		limiter := &stubLimiter{allow: true}
		handler := New(app.New(store, objects, app.Limits{}), nil, NewReadGuard(limiter, []string{"https://yinxu.fun"}, nil))

		engine := gin.New()
		engine.Use(middleware.Boundary(nil))
		engine.GET("/api/commands/media/file", handler.File)

		req := httptest.NewRequest(http.MethodGet, "https://yinxu.fun/api/commands/media/file?assetUuid="+assetID, nil)
		req.Header.Set("Referer", "https://yinxu.fun/e/test")
		rec := httptest.NewRecorder()
		engine.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected 200, got %d: %s", rec.Code, rec.Body.String())
		}
		if got := rec.Header().Get("Cache-Control"); got != constants.PublicMediaCacheControl {
			t.Fatalf("unexpected Cache-Control: %q", got)
		}
		if got := rec.Header().Get("ETag"); got != `"abc123"` {
			t.Fatalf("unexpected ETag: %q", got)
		}
		if objects.reads != 1 {
			t.Fatalf("expected 1 object read, got %d", objects.reads)
		}

		req304 := httptest.NewRequest(http.MethodGet, "https://yinxu.fun/api/commands/media/file?assetUuid="+assetID, nil)
		req304.Header.Set("If-None-Match", `"abc123"`)
		rec304 := httptest.NewRecorder()
		engine.ServeHTTP(rec304, req304)

		if rec304.Code != http.StatusNotModified {
			t.Fatalf("expected 304, got %d", rec304.Code)
		}
		if objects.reads != 1 {
			t.Fatalf("expected 304 not to read objects again, got %d reads", objects.reads)
		}
	})

	t.Run("hotlink referer returns 403 before touching storage", func(t *testing.T) {
		objects := &stubObjects{body: []byte("fake-png")}
		limiter := &stubLimiter{allow: true}
		handler := New(app.New(store, objects, app.Limits{}), nil, NewReadGuard(limiter, []string{"https://yinxu.fun"}, nil))

		engine := gin.New()
		engine.Use(middleware.Boundary(nil))
		engine.GET("/api/commands/media/file", handler.File)

		req := httptest.NewRequest(http.MethodGet, "https://yinxu.fun/api/commands/media/file?assetUuid="+assetID, nil)
		req.Header.Set("Referer", "https://other-site.example/page")
		rec := httptest.NewRecorder()
		engine.ServeHTTP(rec, req)

		if rec.Code != http.StatusForbidden {
			t.Fatalf("expected 403, got %d", rec.Code)
		}
		if objects.reads != 0 || limiter.calls != 0 {
			t.Fatalf("expected hotlink blocked before rate/storage, got reads=%d limiter=%d", objects.reads, limiter.calls)
		}
	})

	t.Run("rate limit returns 429 with Retry-After", func(t *testing.T) {
		objects := &stubObjects{body: []byte("fake-png")}
		limiter := &stubLimiter{allow: false, retryAfter: 25 * time.Second}
		handler := New(app.New(store, objects, app.Limits{}), nil, NewReadGuard(limiter, []string{"https://yinxu.fun"}, nil))

		engine := gin.New()
		engine.Use(middleware.Boundary(nil))
		engine.GET("/api/commands/media/file", handler.File)

		req := httptest.NewRequest(http.MethodGet, "https://yinxu.fun/api/commands/media/file?assetUuid="+assetID, nil)
		rec := httptest.NewRecorder()
		engine.ServeHTTP(rec, req)

		if rec.Code != http.StatusTooManyRequests {
			t.Fatalf("expected 429, got %d", rec.Code)
		}
		if got := rec.Header().Get("Retry-After"); got != "25" {
			t.Fatalf("expected Retry-After 25, got %q", got)
		}
		if objects.reads != 0 {
			t.Fatalf("expected rate-limited request not to read storage, got %d", objects.reads)
		}
	})

	t.Run("rate limiter error fails open so media remains available", func(t *testing.T) {
		objects := &stubObjects{body: []byte("fake-png")}
		limiter := &stubLimiter{err: errors.New("redis temporary error")}
		handler := New(app.New(store, objects, app.Limits{}), nil, NewReadGuard(limiter, []string{"https://yinxu.fun"}, nil))

		engine := gin.New()
		engine.Use(middleware.Boundary(nil))
		engine.GET("/api/commands/media/file", handler.File)

		req := httptest.NewRequest(http.MethodGet, "https://yinxu.fun/api/commands/media/file?assetUuid="+assetID, nil)
		rec := httptest.NewRecorder()
		engine.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Fatalf("expected fail-open 200, got %d", rec.Code)
		}
	})
}
