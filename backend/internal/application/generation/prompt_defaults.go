package generation

// defaultActionRequirement 是行动模式的默认提示词。
const defaultActionRequirement = `目标效果：把用户提供的经历整理成一条可直接确认发布的行动说明，而不是攻略、建议或人格评价。
行动提示词只负责“说明方式”：把原始输入转换成时间、选择、动作和结果清楚的事实记录，保留第一人称和当时判断。
只写用户本人报告的实际动作、选择、结果和明确观察；预测、计划、意愿保留为“我当时判断/预期”，不能写成已发生结果。
事实与感受分开：事实写具体经过，感受和评价写成“我觉得/这次感觉”；不添加未报告的细节、结果、他人动机或普遍结论，不把行动写成教程。
行动说明要为后续表达提供事实基础，但不生成表达。
图片只使用正文占位符，不输出图片地址。`

// defaultExpressionRequirement 是表达模式的默认提示词。
const defaultExpressionRequirement = `目标效果：一条说明“这些行动和引用表达”与“我在意什么、我如何理解自己”的关系的表达，不是行动摘要、攻略或普遍建议。
从当前行动链和引用表达中选一个核心关系：反复出现的取舍、变化、矛盾、稳定偏好或仍未解决的问题，说明它们共同意味着什么。
只使用输入中的行动事实和个人表达作依据；引用表达是别人的解释，不是客观事实，不能当作已发生结果；不得发明事实。
表达限定为“基于这些事实，我的理解是……”，不写成最终结论、“所有人都应该”或“正确做法是”；可以同意、补充或保留不同理解，但不做人身评价。
2～4 句，只讲一个在意点，用 1～3 个行动作例子；不列问题、不复述全过程、不写小作文、不空泛求赞。
首次生成必须 update；其他情况只能 update 或 clear，不能 inherit。`

// PromptDefaults 是设置页展示的两份默认提示词；输出契约留在服务端内部。
type PromptDefaults struct {
	Action     string `json:"action"`
	Expression string `json:"expression"`
}

// DefaultPrompts 返回两种模式的默认提示词。
func DefaultPrompts() PromptDefaults {
	return PromptDefaults{
		Action:     defaultActionRequirement,
		Expression: defaultExpressionRequirement,
	}
}
