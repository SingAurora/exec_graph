package seo

import (
	"context"
	"encoding/xml"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	appseo "github.com/singaurora/exec-graph/backend/internal/application/seo"
)

type stubSitemapRepo struct {
	items []appseo.SitemapItem
}

func (s *stubSitemapRepo) ListPublicSitemapItems(_ context.Context, _ int) ([]appseo.SitemapItem, error) {
	return s.items, nil
}

func TestRobotsAndSitemapEndpoints(t *testing.T) {
	gin.SetMode(gin.TestMode)
	updated := time.Date(2026, 12, 20, 12, 0, 0, 0, time.UTC)
	svc := appseo.New(&stubSitemapRepo{
		items: []appseo.SitemapItem{
			{Path: "/g/11111111-1111-4111-8111-111111111111", LastMod: updated},
			{Path: "/e/22222222-2222-4222-8222-222222222222", LastMod: updated},
			{Path: "/p/33333333-3333-4333-8333-333333333333", LastMod: updated},
			{Path: "/u/44444444-4444-4444-8444-444444444444", LastMod: updated},
		},
	}, nil, nil, nil, nil)
	h := New(svc)
	r := gin.New()
	r.GET("/robots.txt", h.Robots)
	r.GET("/sitemap.xml", h.Sitemap)
	r.GET("/e/:uuid", h.ExpressionPage)

	// 1. robots.txt 放行公开页并屏蔽 API / MCP，附带 Sitemap 声明
	reqRobots := httptest.NewRequest(http.MethodGet, "https://execgraph.example.com/robots.txt", nil)
	recRobots := httptest.NewRecorder()
	r.ServeHTTP(recRobots, reqRobots)
	if recRobots.Code != http.StatusOK {
		t.Fatalf("expected 200 for robots.txt, got %d", recRobots.Code)
	}
	robotsBody := recRobots.Body.String()
	for _, want := range []string{"Allow: /", "Disallow: /api/", "Disallow: /mcp", "Sitemap: https://execgraph.example.com/sitemap.xml"} {
		if !strings.Contains(robotsBody, want) {
			t.Fatalf("robots.txt missing %q: %s", want, robotsBody)
		}
	}

	// 2. sitemap.xml 可正确解析并包含首页与 4 类公开路径
	reqMap := httptest.NewRequest(http.MethodGet, "https://execgraph.example.com/sitemap.xml", nil)
	recMap := httptest.NewRecorder()
	r.ServeHTTP(recMap, reqMap)
	if recMap.Code != http.StatusOK || !strings.Contains(recMap.Header().Get("Content-Type"), "application/xml") {
		t.Fatalf("unexpected sitemap response: status=%d ct=%s", recMap.Code, recMap.Header().Get("Content-Type"))
	}
	var parsed xmlURLSet
	if err := xml.Unmarshal(recMap.Body.Bytes(), &parsed); err != nil {
		t.Fatalf("invalid sitemap xml: %v\n%s", err, recMap.Body.String())
	}
	if len(parsed.URLs) != 5 {
		t.Fatalf("expected 5 urls (home + 4 public items), got %d", len(parsed.URLs))
	}
	if parsed.URLs[0].Loc != "https://execgraph.example.com/" {
		t.Fatalf("expected home first, got %s", parsed.URLs[0].Loc)
	}

	// 3. 无效 UUID 返回 HTTP 404（不产生软 404）
	reqNotFound := httptest.NewRequest(http.MethodGet, "https://execgraph.example.com/e/not-a-uuid", nil)
	recNotFound := httptest.NewRecorder()
	r.ServeHTTP(recNotFound, reqNotFound)
	if recNotFound.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for invalid uuid, got %d", recNotFound.Code)
	}
}

func TestMarkdownSanitizationAndInlineRefs(t *testing.T) {
	blocks := parseSimpleBlocks("### 小标题\n\n脚步声会切换[X1]，呼应前文[Y1]。<script>alert(1)</script>\n\n![图](asset:11111111-1111-4111-8111-111111111111)")
	if len(blocks) != 2 {
		t.Fatalf("expected 2 blocks (heading + paragraph, image stripped), got %d: %+v", len(blocks), blocks)
	}
	pHTML := string(blocks[1].HTML)
	if strings.Contains(pHTML, "<script>") {
		t.Fatalf("expected script tag to be escaped: %s", pHTML)
	}
	if !strings.Contains(pHTML, `<sup class="ref">[X1]</sup>`) || !strings.Contains(pHTML, `<sup class="ref">[Y1]</sup>`) {
		t.Fatalf("expected inline X1/Y1 sup tags: %s", pHTML)
	}

	summary := summarizeMarkdown("# 标题\n\n**加粗** 文本 ![配图](asset:abc) [链接](https://a.com)", 50)
	if strings.Contains(summary, "**") || strings.Contains(summary, "asset:") {
		t.Fatalf("unexpected raw markdown in summary: %s", summary)
	}
}
