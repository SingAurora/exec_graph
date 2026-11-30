package action

// inheritedDocumentID 返回主要来源的已发布表达版本；合入来源不覆盖主要来源。
func inheritedDocumentID(sources []GenerationSource) string {
	if len(sources) == 0 {
		return ""
	}
	return sources[0].ExpressionID
}
