// Package seo 提供面向搜索引擎（百度/Google）与社交分享卡片的公开直出 HTML、robots.txt 与 sitemap.xml 端点。
package seo

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"html/template"
	"net/http"
	"net/url"
	"regexp"
	"strings"
	"sync"
	"time"
	"unicode/utf8"

	"github.com/gin-gonic/gin"
	appseo "github.com/singaurora/exec-graph/backend/internal/application/seo"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
)

const sitemapCacheTTL = 10 * time.Minute

type cachedSitemap struct {
	xml       []byte
	expiresAt time.Time
}

// Handler 提供公开内容页的 SSR 直出 HTML 与站点地图接口。
type Handler struct {
	service *appseo.Service

	mu           sync.RWMutex
	sitemapCache map[string]cachedSitemap
}

// New 创建 SEO HTTP 处理器。
func New(service *appseo.Service) *Handler {
	return &Handler{
		service:      service,
		sitemapCache: make(map[string]cachedSitemap),
	}
}

// Robots 返回标准 robots.txt，放行公开内容路径并屏蔽 API 与 MCP 协议入口。
func (h *Handler) Robots(c *gin.Context) {
	origin := requestOrigin(c)
	var b strings.Builder
	b.WriteString("User-agent: *\n")
	b.WriteString("Allow: /\n")
	b.WriteString("Disallow: /api/\n")
	b.WriteString("Disallow: /mcp\n")
	if origin != "" {
		b.WriteString("\nSitemap: ")
		b.WriteString(origin)
		b.WriteString("/sitemap.xml\n")
	}
	c.Header("Cache-Control", "public, max-age=3600")
	c.Data(http.StatusOK, "text/plain; charset=utf-8", []byte(b.String()))
}

type xmlURLSet struct {
	XMLName xml.Name `xml:"urlset"`
	Xmlns   string   `xml:"xmlns,attr"`
	URLs    []xmlURL `xml:"url"`
}

type xmlURL struct {
	Loc     string `xml:"loc"`
	LastMod string `xml:"lastmod,omitempty"`
}

// Sitemap 动态生成全站公开资源的 sitemap.xml（带 10 分钟内存缓存）。
func (h *Handler) Sitemap(c *gin.Context) {
	origin := requestOrigin(c)
	now := time.Now()

	h.mu.RLock()
	if cached, ok := h.sitemapCache[origin]; ok && now.Before(cached.expiresAt) {
		body := cached.xml
		h.mu.RUnlock()
		c.Header("Cache-Control", "public, max-age=600")
		c.Data(http.StatusOK, "application/xml; charset=utf-8", body)
		return
	}
	h.mu.RUnlock()

	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()

	var items []appseo.SitemapItem
	if h.service != nil {
		list, err := h.service.ListSitemapItems(ctx)
		if err != nil {
			c.Data(http.StatusInternalServerError, "text/plain; charset=utf-8", []byte("生成站点地图失败"))
			return
		}
		items = list
	}

	urls := make([]xmlURL, 0, len(items)+1)
	if origin != "" {
		urls = append(urls, xmlURL{
			Loc:     origin + "/",
			LastMod: timezone.InChina(now).Format(time.RFC3339),
		})
	}
	for _, item := range items {
		loc := item.Path
		if origin != "" {
			loc = origin + item.Path
		}
		entry := xmlURL{Loc: loc}
		if !item.LastMod.IsZero() {
			entry.LastMod = timezone.InChina(item.LastMod).Format(time.RFC3339)
		}
		urls = append(urls, entry)
	}

	payload := xmlURLSet{
		Xmlns: "http://www.sitemaps.org/schemas/sitemap/0.9",
		URLs:  urls,
	}
	raw, err := xml.MarshalIndent(payload, "", "  ")
	if err != nil {
		c.Data(http.StatusInternalServerError, "text/plain; charset=utf-8", []byte("序列化站点地图失败"))
		return
	}
	body := append([]byte(xml.Header), raw...)

	h.mu.Lock()
	h.sitemapCache[origin] = cachedSitemap{xml: body, expiresAt: now.Add(sitemapCacheTTL)}
	h.mu.Unlock()

	c.Header("Cache-Control", "public, max-age=600")
	c.Data(http.StatusOK, "application/xml; charset=utf-8", body)
}

// GraphPage 直出公开引文图页（/g/:uuid），包含图简介、下属问题与观点列表内链。
func (h *Handler) GraphPage(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	data, err := h.service.GetGraphPage(ctx, c.Param("uuid"))
	if err != nil {
		renderErrorPage(c, err)
		return
	}
	origin := requestOrigin(c)
	canonical := joinOrigin(origin, "/g/"+data.Graph.ID)
	appHref := "/#graph?graphUuid=" + url.QueryEscape(data.Graph.ID)
	desc := summarizeMarkdown(data.Graph.Description, 150)
	if desc == "" {
		desc = fmt.Sprintf("引序引文图《%s》：收录 %d 个问题与 %d 篇观点。", data.Graph.Title, data.Graph.ProblemCount, data.Graph.ExpressionCount)
	}

	ld := map[string]any{
		"@context":    "https://schema.org",
		"@type":       "CollectionPage",
		"name":        data.Graph.Title,
		"description": desc,
		"url":         canonical,
	}

	view := graphPageView{
		pageMeta: pageMeta{
			Title:       data.Graph.Title + " - 引文图 - 引序",
			Heading:     data.Graph.Title,
			Description: desc,
			Canonical:   canonical,
			OGType:      "website",
			AppHref:     appHref,
			JSONLD:      marshalJSONLD(ld),
		},
		DescriptionBlocks: parseSimpleBlocks(data.Graph.Description),
		ProblemCount:      data.Graph.ProblemCount,
		ExpressionCount:   data.Graph.ExpressionCount,
		ParticipantCount:  data.Graph.ParticipantCount,
		Problems:          make([]linkCard, 0, len(data.Problems)),
		Expressions:       make([]linkCard, 0, len(data.Expressions)),
	}
	for _, p := range data.Problems {
		view.Problems = append(view.Problems, linkCard{
			Href:    "/p/" + p.UUID,
			Title:   p.Title,
			Excerpt: summarizeMarkdown(p.RuleText, 110),
			Meta:    fmt.Sprintf("%d 篇回应", p.AnswerCount),
		})
	}
	for _, e := range data.Expressions {
		author := ""
		if e.Author != nil {
			author = e.Author.Name
		}
		view.Expressions = append(view.Expressions, linkCard{
			Href:    "/e/" + e.UUID,
			Title:   e.Title,
			Excerpt: summarizeMarkdown(e.Markdown, 120),
			Meta:    formatJoin(" · ", author, fmt.Sprintf("%d 次被引用", e.CitationCount)),
		})
	}
	renderHTML(c, http.StatusOK, graphTmpl, view)
}

// ExpressionPage 直出公开观点页（/e/:uuid），含正文、行动依据（X1…）、引用与被引用内链。
func (h *Handler) ExpressionPage(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	data, err := h.service.GetExpressionPage(ctx, c.Param("uuid"))
	if err != nil {
		renderErrorPage(c, err)
		return
	}
	d := data.Detail
	origin := requestOrigin(c)
	canonical := joinOrigin(origin, "/e/"+d.UUID)
	appHref := "/#graph?" + url.Values{
		"graphUuid": {d.GraphUUID},
		"nodeUuid":  {d.UUID},
		"document":  {"expression"},
	}.Encode()
	desc := summarizeMarkdown(d.Markdown, 155)
	if desc == "" {
		desc = d.Title
	}
	authorName := "引序用户"
	if d.Author != nil && strings.TrimSpace(d.Author.Name) != "" {
		authorName = d.Author.Name
	}

	ld := map[string]any{
		"@context":      "https://schema.org",
		"@type":         "Article",
		"headline":      d.Title,
		"description":   desc,
		"datePublished": d.CreatedAt,
		"dateModified":  d.UpdatedAt,
		"url":           canonical,
		"author": map[string]any{
			"@type": "Person",
			"name":  authorName,
			"url":   joinOrigin(origin, "/u/"+d.AuthorUUID),
		},
	}

	view := expressionPageView{
		pageMeta: pageMeta{
			Title:       d.Title + " - 引序",
			Heading:     d.Title,
			Description: desc,
			Canonical:   canonical,
			OGType:      "article",
			AppHref:     appHref,
			JSONLD:      marshalJSONLD(ld),
		},
		AuthorName:  authorName,
		AuthorHref:  "/u/" + d.AuthorUUID,
		Code:        d.Code,
		GraphTitle:  d.GraphTitle,
		GraphHref:   "/g/" + d.GraphUUID,
		PublishedAt: formatChinaDate(d.CreatedAt),
		Model:       d.Model,
		BodyBlocks:  parseSimpleBlocks(d.Markdown),
	}
	if d.Problem != nil {
		view.Problem = &problemCardView{
			Href:          "/p/" + d.Problem.UUID,
			Title:         d.Problem.Title,
			ReviewSummary: strings.TrimSpace(d.Problem.ReviewSummary),
		}
	}
	for i, act := range d.EvidenceActions {
		view.Actions = append(view.Actions, actionRefView{
			Code:       fmt.Sprintf("X%d", i+1),
			GlobalCode: act.Code,
			Title:      fallbackText(act.Title, "个人行动记录"),
			Summary:    summarizeMarkdown(act.Markdown, 180),
			Date:       formatChinaDate(act.CreatedAt),
		})
	}
	for i, cite := range d.Citations {
		citeAuthor := ""
		if cite.SourceAuthor != nil {
			citeAuthor = cite.SourceAuthor.Name
		}
		view.Citations = append(view.Citations, citationRefView{
			Code:       fmt.Sprintf("Y%d", i+1),
			GlobalCode: cite.SourceCode,
			Href:       "/e/" + cite.SourceExpressionUUID,
			Title:      fallbackText(cite.SourceTitle, "被引用的观点"),
			AuthorName: citeAuthor,
			StanceText: stanceLabel(cite.Stance),
			Opinion:    cite.Opinion,
		})
	}
	for _, cite := range d.CitedBy {
		citeAuthor := ""
		if cite.TargetAuthor != nil {
			citeAuthor = cite.TargetAuthor.Name
		}
		view.CitedBy = append(view.CitedBy, citationRefView{
			Href:       "/e/" + cite.TargetExpressionUUID,
			Title:      fallbackText(cite.TargetTitle, "引用该观点的文章"),
			AuthorName: citeAuthor,
			StanceText: stanceLabel(cite.Stance),
			Opinion:    cite.Opinion,
		})
	}
	renderHTML(c, http.StatusOK, expressionTmpl, view)
}

// ProblemPage 直出公开问题页（/p/:uuid），包含问题规则与全部合规观点回答链接。
func (h *Handler) ProblemPage(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	data, err := h.service.GetProblemPage(ctx, c.Param("uuid"))
	if err != nil {
		renderErrorPage(c, err)
		return
	}
	p := data.Problem
	origin := requestOrigin(c)
	canonical := joinOrigin(origin, "/p/"+p.UUID)
	appHref := "/#graph?" + url.Values{
		"graphUuid":   {p.GraphUUID},
		"problemUuid": {p.UUID},
	}.Encode()
	desc := summarizeMarkdown(p.RuleText, 150)
	if desc == "" {
		desc = p.Title
	}

	ld := map[string]any{
		"@context": "https://schema.org",
		"@type":    "QAPage",
		"mainEntity": map[string]any{
			"@type":       "Question",
			"name":        p.Title,
			"text":        desc,
			"answerCount": p.AnswerCount,
		},
	}

	view := problemPageView{
		pageMeta: pageMeta{
			Title:       p.Title + " - 问题 - 引序",
			Heading:     p.Title,
			Description: desc,
			Canonical:   canonical,
			OGType:      "article",
			AppHref:     appHref,
			JSONLD:      marshalJSONLD(ld),
		},
		GraphTitle:  p.GraphTitle,
		GraphHref:   "/g/" + p.GraphUUID,
		RuleBlocks:  parseSimpleBlocks(p.RuleText),
		AnswerCount: int(p.AnswerCount),
		Answers:     make([]linkCard, 0, len(data.Answers)),
	}
	for _, ans := range data.Answers {
		author := ""
		if ans.Author != nil {
			author = ans.Author.Name
		}
		view.Answers = append(view.Answers, linkCard{
			Href:    "/e/" + ans.NodeUUID,
			Title:   fallbackText(ans.ExpressionTitle, "查看回答观点"),
			Excerpt: summarizeMarkdown(ans.ExpressionSnapshot, 150),
			Meta:    formatJoin(" · ", author, timezone.InChina(ans.CreatedAt).Format("2006-01-02")),
		})
	}
	renderHTML(c, http.StatusOK, problemTmpl, view)
}

// UserPage 直出公开用户主页（/u/:uuid），包含简介、统计、公开观点与近期公开行动。
func (h *Handler) UserPage(c *gin.Context) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), constants.HTTPRequestTimeout)
	defer cancel()
	data, err := h.service.GetUserPage(ctx, c.Param("uuid"))
	if err != nil {
		renderErrorPage(c, err)
		return
	}
	u := data.Profile
	origin := requestOrigin(c)
	canonical := joinOrigin(origin, "/u/"+u.ID)
	appHref := "/#profile?userUuid=" + url.QueryEscape(u.ID)
	desc := summarizeMarkdown(u.Bio, 150)
	if desc == "" {
		desc = fmt.Sprintf("%s 在引序记录了 %d 条行动、发布了 %d 篇观点，共获得 %d 次引用。", u.Name, data.Stats.Actions, data.Stats.Expressions, data.Stats.Citations)
	}

	ld := map[string]any{
		"@context": "https://schema.org",
		"@type":    "ProfilePage",
		"mainEntity": map[string]any{
			"@type":       "Person",
			"name":        u.Name,
			"description": desc,
			"url":         canonical,
		},
	}

	view := userPageView{
		pageMeta: pageMeta{
			Title:       u.Name + " - 引序",
			Heading:     u.Name,
			Description: desc,
			Canonical:   canonical,
			OGType:      "profile",
			AppHref:     appHref,
			JSONLD:      marshalJSONLD(ld),
		},
		BioBlocks:   parseSimpleBlocks(u.Bio),
		Stats:       data.Stats,
		Expressions: make([]linkCard, 0, len(data.Expressions)),
		Actions:     make([]actionRefView, 0, len(data.Actions)),
	}
	for _, e := range data.Expressions {
		view.Expressions = append(view.Expressions, linkCard{
			Href:    "/e/" + e.UUID,
			Title:   e.Title,
			Excerpt: summarizeMarkdown(e.Markdown, 120),
			Meta:    formatJoin(" · ", e.GraphTitle, fmt.Sprintf("%d 次被引用", e.CitationCount)),
		})
	}
	for _, a := range data.Actions {
		view.Actions = append(view.Actions, actionRefView{
			Title:   fallbackText(a.Title, "个人行动记录"),
			Summary: summarizeMarkdown(a.Markdown, 130),
			Date:    formatChinaDate(a.CreatedAt),
		})
	}
	renderHTML(c, http.StatusOK, userTmpl, view)
}

func renderHTML(c *gin.Context, status int, tmpl *template.Template, data any) {
	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, data); err != nil {
		c.Data(http.StatusInternalServerError, "text/plain; charset=utf-8", []byte("页面渲染失败"))
		return
	}
	c.Header("Cache-Control", "public, max-age=120")
	c.Data(status, "text/html; charset=utf-8", buf.Bytes())
}

func renderErrorPage(c *gin.Context, err error) {
	status := http.StatusInternalServerError
	msg := "页面暂时无法加载，请稍后重试。"
	var appErr *fault.Error
	if errors.As(err, &appErr) && (appErr.Code == fault.NotFound || appErr.Code == fault.Invalid) {
		status = http.StatusNotFound
		msg = "你访问的内容不存在或已被删除。"
	}
	renderHTML(c, status, notFoundTmpl, pageMeta{
		Title:       "页面不存在 - 引序",
		Heading:     "内容未找到",
		Description: msg,
		AppHref:     "/",
	})
}

func requestOrigin(c *gin.Context) string {
	host := strings.TrimSpace(c.GetHeader("X-Forwarded-Host"))
	if host == "" {
		host = strings.TrimSpace(c.Request.Host)
	}
	if host == "" {
		return ""
	}
	scheme := strings.TrimSpace(c.GetHeader("X-Forwarded-Proto"))
	if scheme == "" {
		if c.Request.TLS != nil {
			scheme = "https"
		} else {
			scheme = "http"
		}
	}
	return scheme + "://" + host
}

func joinOrigin(origin, path string) string {
	if origin == "" {
		return path
	}
	return origin + path
}

func marshalJSONLD(payload any) template.JS {
	raw, err := json.Marshal(payload)
	if err != nil {
		return "{}"
	}
	// 防止脚本闭合注入，安全转义 </script>
	safe := strings.ReplaceAll(string(raw), "</", `<\/`)
	return template.JS(safe)
}

var (
	mdFenceRe   = regexp.MustCompile("(?s)```[^\\n]*\\n.*?```")
	mdDetailsRe = regexp.MustCompile(`(?m)^:::details(?:[ \t]+(.+))?$|^:::$`)
	mdCalloutRe = regexp.MustCompile(`(?i)\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]\s*`)
	mdImageRe   = regexp.MustCompile(`!\[[^\]]*\]\([^)]*\)`)
	mdLinkRe    = regexp.MustCompile(`\[([^\]]+)\]\([^)]*\)`)
	mdHeadingRe = regexp.MustCompile(`(?m)^#{1,6}\s+`)
	mdSpaceRe   = regexp.MustCompile(`\s+`)
	inlineRefRe = regexp.MustCompile(`\[([XY][1-9]\d*(?:\s*[,，、]\s*[XY][1-9]\d*)*)\]`)
)

func summarizeMarkdown(raw string, maxRunes int) string {
	s := strings.TrimSpace(strings.ReplaceAll(raw, "\r\n", "\n"))
	if s == "" {
		return ""
	}
	s = mdFenceRe.ReplaceAllString(s, " ")
	s = mdDetailsRe.ReplaceAllString(s, "$1")
	s = mdCalloutRe.ReplaceAllString(s, "")
	s = mdImageRe.ReplaceAllString(s, " ")
	s = mdLinkRe.ReplaceAllString(s, "$1")
	s = mdHeadingRe.ReplaceAllString(s, "")
	s = strings.NewReplacer("```", " ", "`", "", "**", "", "__", "", "*", "", ">", " ", "\r", " ", "\n", " ").Replace(s)
	s = strings.TrimSpace(mdSpaceRe.ReplaceAllString(s, " "))
	if maxRunes <= 0 || utf8.RuneCountInString(s) <= maxRunes {
		return s
	}
	runes := []rune(s)
	return strings.TrimSpace(string(runes[:maxRunes])) + "…"
}

type htmlBlock struct {
	Tag  string
	HTML template.HTML
}

func parseSimpleBlocks(markdown string) []htmlBlock {
	raw := strings.ReplaceAll(strings.TrimSpace(markdown), "\r\n", "\n")
	if raw == "" {
		return nil
	}
	lines := strings.Split(raw, "\n")
	var blocks []htmlBlock
	var para []string
	flushPara := func() {
		if len(para) == 0 {
			return
		}
		text := strings.TrimSpace(strings.Join(para, " "))
		para = nil
		if text != "" {
			blocks = append(blocks, htmlBlock{Tag: "p", HTML: formatInlineSafe(text)})
		}
	}
	inFence := false
	for _, line := range lines {
		trimmed := strings.TrimSpace(line)
		if strings.HasPrefix(trimmed, "```") {
			flushPara()
			inFence = !inFence
			continue
		}
		if inFence {
			continue
		}
		if trimmed == "" || trimmed == "---" || trimmed == "***" || trimmed == ":::" {
			flushPara()
			continue
		}
		if strings.HasPrefix(trimmed, ":::details") {
			flushPara()
			heading := strings.TrimSpace(strings.TrimPrefix(trimmed, ":::details"))
			if heading != "" {
				blocks = append(blocks, htmlBlock{Tag: "h2", HTML: formatInlineSafe(heading)})
			}
			continue
		}
		if strings.HasPrefix(trimmed, "#") {
			flushPara()
			heading := strings.TrimSpace(strings.TrimLeft(trimmed, "#"))
			if heading != "" {
				blocks = append(blocks, htmlBlock{Tag: "h2", HTML: formatInlineSafe(heading)})
			}
			continue
		}
		if strings.HasPrefix(trimmed, ">") {
			flushPara()
			quote := strings.TrimSpace(mdCalloutRe.ReplaceAllString(strings.TrimPrefix(trimmed, ">"), ""))
			if quote != "" {
				blocks = append(blocks, htmlBlock{Tag: "blockquote", HTML: formatInlineSafe(quote)})
			}
			continue
		}
		if strings.HasPrefix(trimmed, "- ") || strings.HasPrefix(trimmed, "* ") {
			flushPara()
			item := strings.TrimSpace(trimmed[2:])
			if item != "" {
				blocks = append(blocks, htmlBlock{Tag: "li", HTML: formatInlineSafe(item)})
			}
			continue
		}
		// 图片行在纯语义 SEO 页中略过原始 markdown 语法，避免输出 ![...](asset:...)
		if strings.HasPrefix(trimmed, "![") && strings.Contains(trimmed, "](") {
			flushPara()
			continue
		}
		para = append(para, trimmed)
	}
	flushPara()
	return blocks
}

func formatInlineSafe(text string) template.HTML {
	// 先做完整 HTML 转义，再将 [X1]/[Y1] 角标转为语义 <sup>
	cleaned := mdLinkRe.ReplaceAllString(text, "$1")
	cleaned = strings.ReplaceAll(cleaned, "**", "")
	escaped := template.HTMLEscapeString(cleaned)
	withRefs := inlineRefRe.ReplaceAllString(escaped, `<sup class="ref">[$1]</sup>`)
	return template.HTML(withRefs)
}

func formatChinaDate(iso string) string {
	t, err := time.Parse(time.RFC3339, iso)
	if err != nil {
		if len(iso) >= 10 {
			return iso[:10]
		}
		return iso
	}
	return timezone.InChina(t).Format("2006-01-02")
}

func stanceLabel(stance string) string {
	switch stance {
	case "doubt":
		return "质疑"
	case "reject":
		return "反对"
	default:
		return "认可"
	}
}

func fallbackText(s, def string) string {
	if strings.TrimSpace(s) == "" {
		return def
	}
	return s
}

func formatJoin(sep string, parts ...string) string {
	filtered := make([]string, 0, len(parts))
	for _, p := range parts {
		if t := strings.TrimSpace(p); t != "" {
			filtered = append(filtered, t)
		}
	}
	return strings.Join(filtered, sep)
}
