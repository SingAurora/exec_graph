package catalogue

import "strings"

const maxSearchTerms = 8

// splitSearchTerms 按空白拆分搜索词，去重（忽略大小写）并限制最多词数。
func splitSearchTerms(keyword string) []string {
	fields := strings.Fields(keyword)
	if len(fields) == 0 {
		return nil
	}
	terms := make([]string, 0, min(len(fields), maxSearchTerms))
	seen := make(map[string]struct{}, len(fields))
	for _, field := range fields {
		lower := strings.ToLower(field)
		if _, ok := seen[lower]; ok {
			continue
		}
		seen[lower] = struct{}{}
		terms = append(terms, field)
		if len(terms) >= maxSearchTerms {
			break
		}
	}
	return terms
}

// escapeLike 转义 MySQL LIKE 通配符与反斜杠，确保用户输入按字面匹配。
func escapeLike(term string) string {
	replacer := strings.NewReplacer(
		`\`, `\\`,
		`%`, `\%`,
		`_`, `\_`,
	)
	return replacer.Replace(term)
}
