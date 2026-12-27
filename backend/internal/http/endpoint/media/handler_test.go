package media

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"
)

func TestParseFileQueryAllowsOptionalVariantAndRejectsUnknownParams(t *testing.T) {
	gin.SetMode(gin.TestMode)

	cases := []struct {
		name        string
		target      string
		wantUUID    string
		wantVariant string
		wantErr     bool
	}{
		{"only assetUuid", "/api/commands/media/file?assetUuid=abc", "abc", "", false},
		{"with preview variant", "/api/commands/media/file?assetUuid=abc&variant=preview", "abc", "preview", false},
		{"with original variant", "/api/commands/media/file?assetUuid=abc&variant=original", "abc", "original", false},
		{"missing assetUuid", "/api/commands/media/file?variant=preview", "", "", true},
		{"unknown extra param", "/api/commands/media/file?assetUuid=abc&foo=bar", "", "", true},
		{"duplicate variant", "/api/commands/media/file?assetUuid=abc&variant=preview&variant=original", "", "", true},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			rec := httptest.NewRecorder()
			c, _ := gin.CreateTestContext(rec)
			c.Request = httptest.NewRequest(http.MethodGet, tc.target, nil)
			u, v, err := parseFileQuery(c)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error for %s, got uuid=%q variant=%q", tc.target, u, v)
				}
				return
			}
			if err != nil || u != tc.wantUUID || v != tc.wantVariant {
				t.Fatalf("unexpected result for %s: uuid=%q variant=%q err=%v", tc.target, u, v, err)
			}
		})
	}
}
