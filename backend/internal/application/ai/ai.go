// Package ai 定义平台模型调用抽象与默认提示词契约。
package ai

import "context"

// ToolFunction 描述暴露给模型的只读业务工具函数签名。
type ToolFunction struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	Parameters  map[string]any `json:"parameters"`
}

// ToolDefinition 是 OpenAI 兼容协议中的工具声明项。
type ToolDefinition struct {
	Type     string       `json:"type"`
	Function ToolFunction `json:"function"`
}

// ToolCallFunction 描述模型发起单次工具调用的名称与 JSON 参数。
type ToolCallFunction struct {
	Name      string `json:"name"`
	Arguments string `json:"arguments"`
}

// ToolCall 描述模型返回的单个工具调用请求。
type ToolCall struct {
	ID       string           `json:"id"`
	Type     string           `json:"type"`
	Function ToolCallFunction `json:"function"`
}

// Message 描述传给上游模型的角色、正文及可选工具调用上下文。
type Message struct {
	Role             string     `json:"role"`
	Content          string     `json:"content"`
	ReasoningContent string     `json:"reasoning_content,omitempty"`
	ToolCalls        []ToolCall `json:"tool_calls,omitempty"`
	ToolCallID       string     `json:"tool_call_id,omitempty"`
}

// Completion 是平台模型返回的正文、可选工具调用与 token 用量。
type Completion struct {
	Content                   string
	ReasoningContent          string
	ToolCalls                 []ToolCall
	FinishReason              string
	InputTokens, OutputTokens uint32
}

// Provider 由组合根注入平台模型客户端，不接受用户密钥或任意上游地址。
type Provider interface {
	Model() string
	Complete(context.Context, []Message) (Completion, error)
}

// ToolProvider 是支持只读业务工具调用的扩展模型接口。
type ToolProvider interface {
	Provider
	CompleteWithTools(context.Context, []Message, []ToolDefinition) (Completion, error)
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
