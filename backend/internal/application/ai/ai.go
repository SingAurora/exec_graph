// Package ai 定义平台模型调用抽象与默认提示词契约。
package ai

import "context"

// Message 描述传给上游模型的角色与正文。
type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

// Completion 是平台模型返回的正文与 token 用量。
type Completion struct {
	Content                   string
	InputTokens, OutputTokens uint32
}

// Provider 由组合根注入平台模型客户端，不接受用户密钥或任意上游地址。
type Provider interface {
	Model() string
	Complete(context.Context, []Message) (Completion, error)
}

// defaultExpressionRequirement 是图观点提示词的默认参考文本。
const defaultExpressionRequirement = `目标效果：一条说明“这些行动和引用观点”与“我在意什么、我如何理解自己”的关系的观点，不是行动摘要、攻略或普遍建议。
从当前行动链和引用观点中选一个核心关系：反复出现的取舍、变化、矛盾、稳定偏好或仍未解决的问题，说明它们共同意味着什么。
只使用输入中的行动事实和个人观点作依据；引用观点是别人的解释，不是客观事实，不能当作已发生结果；不得发明事实。
观点限定为“基于这些事实，我的理解是……”，不写成最终结论、“所有人都应该”或“正确做法是”；可以同意、补充或保留不同理解，但不做人身评价。
2～4 句，只讲一个在意点，用 1～3 个行动作例子；不列问题、不复述全过程、不写小作文、不空泛求赞。
首次生成必须 update；其他情况只能 update 或 clear，不能 inherit。`

// PromptDefaults 是图设置展示的默认提示词。
type PromptDefaults struct {
	Expression string `json:"expression"`
}

// DefaultPrompts 返回默认表达提示词。
func DefaultPrompts() PromptDefaults {
	return PromptDefaults{
		Expression: defaultExpressionRequirement,
	}
}
