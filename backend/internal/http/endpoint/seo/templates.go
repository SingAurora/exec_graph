package seo

import (
	"html/template"

	appcatalogue "github.com/singaurora/exec-graph/backend/internal/application/catalogue"
)

type pageMeta struct {
	Title       string
	Heading     string
	Description string
	Canonical   string
	OGType      string
	AppHref     string
	JSONLD      template.JS
}

type linkCard struct {
	Href    string
	Title   string
	Excerpt string
	Meta    string
}

type problemCardView struct {
	Href          string
	Title         string
	ReviewSummary string
}

type actionRefView struct {
	Code       string
	GlobalCode string
	Title      string
	Summary    string
	Date       string
}

type citationRefView struct {
	Code       string
	GlobalCode string
	Href       string
	Title      string
	AuthorName string
	StanceText string
	Opinion    string
}

type graphPageView struct {
	pageMeta
	DescriptionBlocks []htmlBlock
	ProblemCount      int
	ExpressionCount   int
	ParticipantCount  int
	Problems          []linkCard
	Expressions       []linkCard
}

type expressionPageView struct {
	pageMeta
	AuthorName  string
	AuthorHref  string
	Code        string
	GraphTitle  string
	GraphHref   string
	PublishedAt string
	Model       string
	BodyBlocks  []htmlBlock
	Problem     *problemCardView
	Actions     []actionRefView
	Citations   []citationRefView
	CitedBy     []citationRefView
}

type problemPageView struct {
	pageMeta
	GraphTitle  string
	GraphHref   string
	RuleBlocks  []htmlBlock
	AnswerCount int
	Answers     []linkCard
}

type userPageView struct {
	pageMeta
	BioBlocks   []htmlBlock
	Stats       appcatalogue.ProfileStatsView
	Expressions []linkCard
	Actions     []actionRefView
}

const baseLayout = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{{.Title}}</title>
  <meta name="description" content="{{.Description}}" />
  {{if .Canonical}}<link rel="canonical" href="{{.Canonical}}" />{{end}}
  <meta property="og:site_name" content="引序" />
  <meta property="og:type" content="{{if .OGType}}{{.OGType}}{{else}}website{{end}}" />
  <meta property="og:title" content="{{.Title}}" />
  <meta property="og:description" content="{{.Description}}" />
  {{if .Canonical}}<meta property="og:url" content="{{.Canonical}}" />{{end}}
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  {{if .JSONLD}}<script type="application/ld+json">{{.JSONLD}}</script>{{end}}
  <style>
    :root { color-scheme: light dark; --bg: #f6f7f9; --surface: #ffffff; --ink: #171b26; --copy: #3a4254; --muted: #697386; --line: #e2e6ef; --signal: #3454b4; --signal-soft: #eef2fc; }
    @media (prefers-color-scheme: dark) { :root { --bg: #12151e; --surface: #191d28; --ink: #edf0f7; --copy: #c6cddb; --muted: #8b95ab; --line: #293042; --signal: #7b9bf2; --signal-soft: #1f2842; } }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif; background: var(--bg); color: var(--ink); line-height: 1.75; }
    a { color: var(--signal); text-decoration: none; }
    a:hover { text-decoration: underline; }
    header.top { position: sticky; top: 0; background: var(--surface); border-bottom: 1px solid var(--line); }
    .top-inner { max-width: 800px; margin: 0 auto; padding: 12px 20px; display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .brand { font-weight: 700; font-size: 16px; color: var(--ink); letter-spacing: .02em; }
    .cta { display: inline-flex; align-items: center; padding: 6px 14px; border-radius: 999px; background: var(--signal); color: #fff; font-size: 13px; font-weight: 500; }
    .cta:hover { text-decoration: none; opacity: .92; }
    main { max-width: 800px; margin: 24px auto 56px; padding: 0 20px; }
    .sheet { background: var(--surface); border: 1px solid var(--line); border-radius: 14px; padding: 28px 30px; }
    h1 { margin: 0 0 12px; font-size: 24px; line-height: 1.4; }
    h2 { margin: 22px 0 10px; font-size: 17px; line-height: 1.45; }
    h3 { margin: 26px 0 12px; font-size: 13px; font-weight: 600; color: var(--muted); }
    .meta { font-size: 13px; color: var(--muted); display: flex; flex-wrap: wrap; gap: 8px 14px; padding-bottom: 16px; border-bottom: 1px solid var(--line); }
    .body p { margin: 0 0 14px; color: var(--copy); font-size: 15px; }
    .body blockquote { margin: 14px 0; padding: 10px 14px; border-left: 3px solid var(--signal); background: var(--bg); color: var(--copy); border-radius: 0 8px 8px 0; font-size: 14px; }
    .body li { margin: 6px 0 6px 20px; color: var(--copy); font-size: 15px; }
    .ref { font-size: 11px; color: var(--signal); font-family: ui-monospace, SFMono-Regular, monospace; margin: 0 2px; }
    .sec { margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--line); }
    .card { display: block; padding: 14px 16px; border: 1px solid var(--line); border-radius: 10px; margin-bottom: 10px; background: var(--bg); color: var(--ink); }
    .card:hover { border-color: var(--signal); text-decoration: none; }
    .card-title { font-weight: 600; font-size: 14px; color: var(--ink); }
    .card-meta { font-size: 12px; color: var(--muted); margin-top: 4px; }
    .card-desc { font-size: 13px; color: var(--copy); margin: 6px 0 0; }
    .badge { display: inline-block; padding: 1px 7px; border-radius: 6px; background: var(--signal-soft); color: var(--signal); font-family: ui-monospace, SFMono-Regular, monospace; font-size: 11px; font-weight: 600; margin-right: 6px; }
    .stance { display: inline-block; padding: 1px 8px; border-radius: 999px; border: 1px solid var(--line); font-size: 11px; color: var(--muted); margin-left: 6px; }
    footer { max-width: 800px; margin: 20px auto 40px; padding: 0 20px; font-size: 12px; color: var(--muted); display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  </style>
</head>
<body>
  <header class="top">
    <div class="top-inner">
      <a class="brand" href="/">引序 · Exec Graph</a>
      <a class="cta" href="{{.AppHref}}">在引序中交互浏览 →</a>
    </div>
  </header>
  <main>
    <article class="sheet">
      {{block "content" .}}{{end}}
    </article>
  </main>
  <footer>
    <span>引序，让行动成为表达。</span>
    <a href="{{.AppHref}}">打开完整引文图与互动视图</a>
  </footer>
</body>
</html>`

const blocksPartial = `{{define "blocks"}}<div class="body">{{range .}}{{if eq .Tag "h2"}}<h2>{{.HTML}}</h2>{{else if eq .Tag "blockquote"}}<blockquote>{{.HTML}}</blockquote>{{else if eq .Tag "li"}}<li>{{.HTML}}</li>{{else}}<p>{{.HTML}}</p>{{end}}{{end}}</div>{{end}}`

var (
	graphTmpl = template.Must(template.New("graph").Parse(baseLayout + blocksPartial + `
{{define "content"}}
  <h1>{{.Heading}}</h1>
  <div class="meta">
    <span>引文图</span>
    <span>{{.ExpressionCount}} 篇观点</span>
    <span>{{.ProblemCount}} 个问题</span>
    <span>{{.ParticipantCount}} 位参与者</span>
  </div>
  {{if .DescriptionBlocks}}<div style="margin-top:16px">{{template "blocks" .DescriptionBlocks}}</div>{{end}}
  {{if .Problems}}
    <section class="sec">
      <h3>图内问题</h3>
      {{range .Problems}}
        <a class="card" href="{{.Href}}">
          <div class="card-title">{{.Title}}</div>
          {{if .Meta}}<div class="card-meta">{{.Meta}}</div>{{end}}
          {{if .Excerpt}}<p class="card-desc">{{.Excerpt}}</p>{{end}}
        </a>
      {{end}}
    </section>
  {{end}}
  {{if .Expressions}}
    <section class="sec">
      <h3>图内观点</h3>
      {{range .Expressions}}
        <a class="card" href="{{.Href}}">
          <div class="card-title">{{.Title}}</div>
          {{if .Meta}}<div class="card-meta">{{.Meta}}</div>{{end}}
          {{if .Excerpt}}<p class="card-desc">{{.Excerpt}}</p>{{end}}
        </a>
      {{end}}
    </section>
  {{end}}
{{end}}`))

	expressionTmpl = template.Must(template.New("expression").Parse(baseLayout + blocksPartial + `
{{define "content"}}
  <h1>{{.Heading}}</h1>
  <div class="meta">
    <span>作者：<a href="{{.AuthorHref}}">{{.AuthorName}}</a></span>
    {{if .Code}}<span>编号 {{.Code}}</span>{{end}}
    {{if .GraphTitle}}<span>引文图：<a href="{{.GraphHref}}">{{.GraphTitle}}</a></span>{{end}}
    {{if .PublishedAt}}<span>发布于 {{.PublishedAt}}</span>{{end}}
    {{if .Model}}<span>生成模型：{{.Model}}</span>{{end}}
  </div>
  <div style="margin-top:18px">{{template "blocks" .BodyBlocks}}</div>
  {{if .Problem}}
    <section class="sec">
      <h3>回应问题与规则核验</h3>
      <a class="card" href="{{.Problem.Href}}">
        <div class="card-title">{{.Problem.Title}}</div>
        {{if .Problem.ReviewSummary}}<p class="card-desc">规则核验：{{.Problem.ReviewSummary}}</p>{{end}}
      </a>
    </section>
  {{end}}
  {{if .Actions}}
    <section class="sec">
      <h3>行动依据</h3>
      {{range .Actions}}
        <div class="card">
          <div class="card-title"><span class="badge">{{.Code}}</span>{{.Title}}{{if .GlobalCode}}<span class="stance">{{.GlobalCode}}</span>{{end}}</div>
          {{if .Date}}<div class="card-meta">{{.Date}}</div>{{end}}
          {{if .Summary}}<p class="card-desc">{{.Summary}}</p>{{end}}
        </div>
      {{end}}
    </section>
  {{end}}
  {{if .Citations}}
    <section class="sec">
      <h3>引用观点</h3>
      {{range .Citations}}
        <a class="card" href="{{.Href}}">
          <div class="card-title"><span class="badge">{{.Code}}</span>{{.Title}}{{if .GlobalCode}}<span class="stance">{{.GlobalCode}}</span>{{end}}<span class="stance">{{.StanceText}}</span></div>
          {{if .AuthorName}}<div class="card-meta">作者：{{.AuthorName}}</div>{{end}}
          {{if .Opinion}}<p class="card-desc">理由：{{.Opinion}}</p>{{end}}
        </a>
      {{end}}
    </section>
  {{end}}
  {{if .CitedBy}}
    <section class="sec">
      <h3>被以下观点引用</h3>
      {{range .CitedBy}}
        <a class="card" href="{{.Href}}">
          <div class="card-title">{{.Title}}<span class="stance">{{.StanceText}}</span></div>
          {{if .AuthorName}}<div class="card-meta">作者：{{.AuthorName}}</div>{{end}}
          {{if .Opinion}}<p class="card-desc">理由：{{.Opinion}}</p>{{end}}
        </a>
      {{end}}
    </section>
  {{end}}
{{end}}`))

	problemTmpl = template.Must(template.New("problem").Parse(baseLayout + blocksPartial + `
{{define "content"}}
  <h1>{{.Heading}}</h1>
  <div class="meta">
    <span>问题</span>
    {{if .GraphTitle}}<span>引文图：<a href="{{.GraphHref}}">{{.GraphTitle}}</a></span>{{end}}
    <span>{{.AnswerCount}} 篇合规回应</span>
  </div>
  {{if .RuleBlocks}}
    <section class="sec" style="margin-top:16px;padding-top:14px;border-top:none">
      <h3>回应规则</h3>
      {{template "blocks" .RuleBlocks}}
    </section>
  {{end}}
  {{if .Answers}}
    <section class="sec">
      <h3>合规观点回应</h3>
      {{range .Answers}}
        <a class="card" href="{{.Href}}">
          <div class="card-title">{{.Title}}</div>
          {{if .Meta}}<div class="card-meta">{{.Meta}}</div>{{end}}
          {{if .Excerpt}}<p class="card-desc">{{.Excerpt}}</p>{{end}}
        </a>
      {{end}}
    </section>
  {{end}}
{{end}}`))

	userTmpl = template.Must(template.New("user").Parse(baseLayout + blocksPartial + `
{{define "content"}}
  <h1>{{.Heading}}</h1>
  <div class="meta">
    <span>{{.Stats.Actions}} 条行动</span>
    <span>{{.Stats.Expressions}} 篇观点</span>
    <span>{{.Stats.Citations}} 次被引用{{if gt .Stats.Citations 0}}（认可 {{.Stats.AdoptCitations}} · 质疑 {{.Stats.DoubtCitations}} · 反对 {{.Stats.RejectCitations}}）{{end}}</span>
  </div>
  {{if .BioBlocks}}<div style="margin-top:16px">{{template "blocks" .BioBlocks}}</div>{{end}}
  {{if .Expressions}}
    <section class="sec">
      <h3>发布的观点</h3>
      {{range .Expressions}}
        <a class="card" href="{{.Href}}">
          <div class="card-title">{{.Title}}</div>
          {{if .Meta}}<div class="card-meta">{{.Meta}}</div>{{end}}
          {{if .Excerpt}}<p class="card-desc">{{.Excerpt}}</p>{{end}}
        </a>
      {{end}}
    </section>
  {{end}}
  {{if .Actions}}
    <section class="sec">
      <h3>公开行动记录</h3>
      {{range .Actions}}
        <div class="card">
          <div class="card-title">{{.Title}}</div>
          {{if .Date}}<div class="card-meta">{{.Date}}</div>{{end}}
          {{if .Summary}}<p class="card-desc">{{.Summary}}</p>{{end}}
        </div>
      {{end}}
    </section>
  {{end}}
{{end}}`))

	notFoundTmpl = template.Must(template.New("notfound").Parse(baseLayout + `
{{define "content"}}
  <h1>{{.Heading}}</h1>
  <p style="color:var(--copy)">{{.Description}}</p>
{{end}}`))
)
