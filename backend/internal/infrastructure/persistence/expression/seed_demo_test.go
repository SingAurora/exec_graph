package expression

import (
	"context"
	"strings"
	"testing"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/infrastructure/storage/demomedia"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/location"
)

func TestIdealSeedDatasetInvariants(t *testing.T) {
	users := idealSeedUsers()
	graphs := idealSeedGraphs()
	actions := idealSeedActions()
	exprs := idealSeedExpressions()
	probs := idealSeedProblems()
	tags := idealSeedPrivateTags()
	highlights := idealSeedHighlights()

	if len(users) != 12 {
		t.Fatalf("expected 12 users, got %d", len(users))
	}
	userSet := map[string]seedUserSpec{}
	for _, u := range users {
		if strings.Contains(u.name, "测试") {
			t.Fatalf("user name %q should not contain 测试", u.name)
		}
		if _, ok := location.Lookup(u.locationCode); !ok {
			t.Fatalf("user %s has invalid locationCode %q", u.key, u.locationCode)
		}
		userSet[u.key] = u
	}

	usedDemoFiles := map[string]string{}
	checkDemoFile := func(owner, file string) {
		if file == "" {
			return
		}
		if prev, exists := usedDemoFiles[file]; exists {
			t.Fatalf("demo file %q reused by %s and %s (violates unique object_key)", file, prev, owner)
		}
		usedDemoFiles[file] = owner
		if _, err := (demomedia.Files{}).Read(context.Background(), "demo/v1/"+file); err != nil {
			t.Fatalf("demo file %q for %s unreadable: %v", file, owner, err)
		}
	}

	graphSet := map[string]seedGraphSpec{}
	for _, g := range graphs {
		if utf8.RuneCountInString(g.title) > 32 {
			t.Fatalf("graph %s title exceeds 32 runes: %q", g.key, g.title)
		}
		if utf8.RuneCountInString(g.description) > 512 {
			t.Fatalf("graph %s description exceeds 512 runes", g.key)
		}
		if _, ok := userSet[g.ownerKey]; !ok {
			t.Fatalf("graph %s unknown owner %q", g.key, g.ownerKey)
		}
		checkDemoFile("graph:"+g.key+":avatar", g.avatarDemoFile)
		checkDemoFile("graph:"+g.key+":cover", g.coverDemoFile)
		graphSet[g.key] = g
	}

	actionSet := map[string]seedActionSpec{}
	for _, a := range actions {
		if utf8.RuneCountInString(a.title) > 64 {
			t.Fatalf("action %s title exceeds 64 runes: %q", a.key, a.title)
		}
		if _, ok := userSet[a.authorKey]; !ok {
			t.Fatalf("action %s unknown author %q", a.key, a.authorKey)
		}
		checkDemoFile("action:"+a.key, a.demoImageFile)
		actionSet[a.key] = a
	}

	probSet := map[string]seedProblemSpec{}
	defineCnt, discussCnt := 0, 0
	for _, p := range probs {
		if utf8.RuneCountInString(p.title) > 64 {
			t.Fatalf("problem %s title exceeds 64 runes: %q", p.key, p.title)
		}
		if p.kind == "define" {
			defineCnt++
		} else if p.kind == "discuss" {
			discussCnt++
		} else {
			t.Fatalf("problem %s invalid kind %q", p.key, p.kind)
		}
		probSet[p.key] = p
	}
	if defineCnt != 6 || discussCnt != 6 {
		t.Fatalf("expected 6 define + 6 discuss problems, got %d + %d", defineCnt, discussCnt)
	}

	exprSet := map[string]seedExprSpec{}
	for _, e := range exprs {
		if utf8.RuneCountInString(e.title) > 64 {
			t.Fatalf("expr %s title exceeds 64 runes: %q", e.key, e.title)
		}
		if _, ok := graphSet[e.graphKey]; !ok {
			t.Fatalf("expr %s unknown graph %q", e.key, e.graphKey)
		}
		if _, ok := userSet[e.authorKey]; !ok {
			t.Fatalf("expr %s unknown author %q", e.key, e.authorKey)
		}
		if len(e.turns) == 0 {
			t.Fatalf("expr %s must have AI conversation turns", e.key)
		}
		for _, ak := range e.actionKeys {
			act, ok := actionSet[ak]
			if !ok {
				t.Fatalf("expr %s unknown action %q", e.key, ak)
			}
			if act.authorKey != e.authorKey {
				t.Fatalf("expr %s (%s) uses action %s owned by %s", e.key, e.authorKey, ak, act.authorKey)
			}
		}
		if e.problemKey != "" {
			p, ok := probSet[e.problemKey]
			if !ok || p.graphKey != e.graphKey {
				t.Fatalf("expr %s invalid problem %q", e.key, e.problemKey)
			}
			if strings.TrimSpace(e.problemRuleFeedback) == "" {
				t.Fatalf("expr %s answering %s must provide problemRuleFeedback", e.key, e.problemKey)
			}
		}
		exprSet[e.key] = e
	}

	// 检查 DAG 严格时间先后无环、三态度合规、跨图引用与去中心化作者被引用分布
	crossGraphCitations := 0
	selfCitations := 0
	stanceCounts := map[string]int{}
	receivedByAuthor := map[string]int{}
	actionGraphs := map[string]map[string]bool{}

	for _, e := range exprs {
		for _, ak := range e.actionKeys {
			if actionGraphs[ak] == nil {
				actionGraphs[ak] = map[string]bool{}
			}
			actionGraphs[ak][e.graphKey] = true
		}
		for _, c := range e.cites {
			src, ok := exprSet[c.sourceKey]
			if !ok {
				t.Fatalf("expr %s cites unknown expr %q", e.key, c.sourceKey)
			}
			if src.hoursAgo <= e.hoursAgo {
				t.Fatalf("citation %s(%dh) -> %s(%dh) violates strict chronological DAG", e.key, e.hoursAgo, src.key, src.hoursAgo)
			}
			if c.stance != "adopt" && c.stance != "doubt" && c.stance != "reject" {
				t.Fatalf("expr %s invalid stance %q", e.key, c.stance)
			}
			if utf8.RuneCountInString(c.opinion) == 0 || utf8.RuneCountInString(c.opinion) > 256 {
				t.Fatalf("expr %s citation opinion invalid length", e.key)
			}
			if src.graphKey != e.graphKey {
				crossGraphCitations++
			}
			if src.authorKey == e.authorKey {
				selfCitations++
				if c.stance != "adopt" || c.opinion != constants.SelfCitationFixedOpinion {
					t.Fatalf("self-citation in %s must use adopt + fixed opinion", e.key)
				}
			} else {
				receivedByAuthor[src.authorKey]++
			}
			stanceCounts[c.stance]++
		}
	}

	if crossGraphCitations < 5 {
		t.Fatalf("expected >= 5 cross-graph citations, got %d", crossGraphCitations)
	}
	if selfCitations < 2 {
		t.Fatalf("expected >= 2 self-citations, got %d", selfCitations)
	}
	for _, st := range []string{"adopt", "doubt", "reject"} {
		if stanceCounts[st] == 0 {
			t.Fatalf("missing citation stance %q", st)
		}
	}
	for _, u := range users {
		if receivedByAuthor[u.key] < 2 {
			t.Fatalf("author %s (%s) only received %d cross-author citations; want >= 2 for balanced mesh", u.key, u.name, receivedByAuthor[u.key])
		}
	}
	reusedActions := 0
	for _, gs := range actionGraphs {
		if len(gs) >= 2 {
			reusedActions++
		}
	}
	if reusedActions < 3 {
		t.Fatalf("expected >= 3 actions reused across multiple graphs, got %d", reusedActions)
	}

	// 检查问题回答、私有标签与精选引用合法性
	for _, p := range probs {
		if len(p.answers) < 2 {
			t.Fatalf("problem %s should have >= 2 answers", p.key)
		}
		foundBest := false
		for _, a := range p.answers {
			e, ok := exprSet[a.exprKey]
			if !ok || e.graphKey != p.graphKey {
				t.Fatalf("problem %s answer %s invalid", p.key, a.exprKey)
			}
			if a.exprKey == p.bestExprKey {
				foundBest = true
			}
		}
		if !foundBest {
			t.Fatalf("problem %s bestExprKey %s not in answers", p.key, p.bestExprKey)
		}
	}
	for _, tg := range tags {
		if _, ok := userSet[tg.userKey]; !ok {
			t.Fatalf("private tag unknown user %q", tg.userKey)
		}
		if _, ok := exprSet[tg.exprKey]; !ok {
			t.Fatalf("private tag unknown expr %q", tg.exprKey)
		}
	}
	for uk, list := range highlights {
		if _, ok := userSet[uk]; !ok {
			t.Fatalf("highlight unknown user %q", uk)
		}
		for _, ek := range list {
			e, ok := exprSet[ek]
			if !ok || e.authorKey != uk {
				t.Fatalf("highlight %s for %s must belong to author", ek, uk)
			}
		}
	}
}
