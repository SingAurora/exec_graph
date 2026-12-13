package problem

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/application/submission"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

const submitAnswerCommand = "problems/answer/create"

// Service 协调问题列表读取、规则创建修改以及 AI 评审提交流程。
type Service struct {
	store    Store
	reviewer Reviewer
}

// New 创建问题应用服务。
func New(store Store, reviewer Reviewer) *Service {
	return &Service{store: store, reviewer: reviewer}
}

// List 分页读取行动图下的问题列表，支持按标题和规则正文过滤及排序。
func (s *Service) List(ctx context.Context, graphID, keyword, sort string, page, size int) (ProblemPage, error) {
	if !id.Valid(graphID) {
		return ProblemPage{}, fault.New(fault.Invalid, "引文图标识不合法")
	}
	normalizedSort, err := normalizeProblemSort(sort)
	if err != nil {
		return ProblemPage{}, err
	}
	page, size = normalizePage(page, size, constants.ProblemPageSize)
	return s.store.ListProblems(ctx, graphID, strings.TrimSpace(keyword), normalizedSort, page, size)
}

// ListByAuthor 分页读取指定用户发起的公开问题列表，支持关键词过滤及排序。
func (s *Service) ListByAuthor(ctx context.Context, authorID, keyword, sort string, page, size int) (ProblemPage, error) {
	if !id.Valid(authorID) {
		return ProblemPage{}, fault.New(fault.Invalid, "用户标识不合法")
	}
	normalizedSort, err := normalizeProblemSort(sort)
	if err != nil {
		return ProblemPage{}, err
	}
	page, size = normalizePage(page, size, constants.ProblemPageSize)
	return s.store.ListByAuthor(ctx, authorID, strings.TrimSpace(keyword), normalizedSort, page, size)
}

// ListFeed 分页读取发现页跨图问题流，支持排序和关键词过滤。
func (s *Service) ListFeed(ctx context.Context, keyword, sort string, page, size int) (ProblemPage, error) {
	normalizedSort, err := normalizeProblemSort(sort)
	if err != nil {
		return ProblemPage{}, err
	}
	page, size = normalizePage(page, size, constants.ProblemPageSize)
	return s.store.ListFeed(ctx, strings.TrimSpace(keyword), normalizedSort, page, size)
}

func normalizeProblemSort(sort string) (string, error) {
	sort = strings.TrimSpace(sort)
	if sort == "" {
		return FeedSortAnswers, nil
	}
	if sort != FeedSortAnswers && sort != FeedSortRecent {
		return "", fault.New(fault.Invalid, "问题排序参数不合法")
	}
	return sort, nil
}

// ListFollowed 读取当前账号关注的话题，优先展示未读更新。
func (s *Service) ListFollowed(ctx context.Context, actor identity.Actor, page, size int) (FollowedProblemPage, error) {
	page, size = normalizePage(page, size, constants.ProblemPageSize)
	return s.store.ListFollowed(ctx, actor.UserID, page, size)
}

// Get 读取单个问题的完整信息与置顶最佳回答详情。
func (s *Service) Get(ctx context.Context, problemID string) (ProblemView, error) {
	if !id.Valid(problemID) {
		return ProblemView{}, fault.New(fault.Invalid, "问题标识不合法")
	}
	return s.store.GetProblem(ctx, problemID)
}

// ListAnswers 分页读取问题下的合规回答演进列表，登录用户同时获取最近一条未通过提示。
func (s *Service) ListAnswers(ctx context.Context, problemID, viewerID string, page, size int) (AnswerPage, error) {
	if !id.Valid(problemID) {
		return AnswerPage{}, fault.New(fault.Invalid, "问题标识不合法")
	}
	page, size = normalizePage(page, size, constants.ProblemAnswerPageSize)
	return s.store.ListAnswers(ctx, problemID, viewerID, page, size)
}

// Create 在公开行动图下创建新问题，支持幂等提交键。
func (s *Service) Create(ctx context.Context, actor identity.Actor, key string, input CreateInput) (ProblemView, error) {
	var out ProblemView
	kind, err := normalizeProblemKind(input.Kind)
	if err != nil {
		return out, err
	}
	title, rule, err := validateProblemFields(input.Title, input.RuleText)
	if err != nil || !id.Valid(input.GraphID) {
		if err != nil {
			return out, err
		}
		return out, fault.New(fault.Invalid, "引文图标识不合法")
	}
	err = s.store.Within(ctx, actor, func(tx Transaction) error {
		var err error
		out, err = submission.Run(tx, "problems/create", key, input, func() (ProblemView, error) {
			if err := tx.CheckGraphExists(input.GraphID); err != nil {
				return ProblemView{}, err
			}
			now := time.Now().UTC()
			problemID := id.New()
			if err := tx.CreateProblem(CreateRecord{
				ID:       problemID,
				GraphID:  input.GraphID,
				ActorID:  actor.UserID,
				Kind:     kind,
				Title:    title,
				RuleText: rule,
				Now:      now,
			}); err != nil {
				return ProblemView{}, err
			}
			return tx.ProblemView(problemID)
		})
		return err
	})
	return out, err
}

// Update 允许问题发起人按版本更新问题内容、类型与规则。
func (s *Service) Update(ctx context.Context, actor identity.Actor, input UpdateInput) (ProblemView, error) {
	var out ProblemView
	if !id.Valid(input.ProblemID) || input.ExpectedVersion == 0 {
		return out, fault.New(fault.Invalid, "问题标识或版本号不合法")
	}
	kind, err := normalizeProblemKind(input.Kind)
	if err != nil {
		return out, err
	}
	title, rule, err := validateProblemFields(input.Title, input.RuleText)
	if err != nil {
		return out, err
	}
	err = s.store.Within(ctx, actor, func(tx Transaction) error {
		if err := tx.UpdateProblem(UpdateRecord{
			ProblemID:       input.ProblemID,
			ActorID:         actor.UserID,
			ExpectedVersion: input.ExpectedVersion,
			Kind:            kind,
			Title:           title,
			RuleText:        rule,
			Now:             time.Now().UTC(),
		}); err != nil {
			return err
		}
		var err error
		out, err = tx.ProblemView(input.ProblemID)
		return err
	})
	return out, err
}

func normalizeProblemKind(raw string) (string, error) {
	kind := strings.TrimSpace(raw)
	if kind == "" {
		return KindDefine, nil
	}
	if kind != KindDefine && kind != KindDiscuss {
		return "", fault.New(fault.Invalid, "问题类型只能是 define 或 discuss")
	}
	return kind, nil
}

// SubmitAnswer 提交本图内含表达节点参与问题校验、AI 规则/擂台对比评审并记录推理链。
func (s *Service) SubmitAnswer(ctx context.Context, actor identity.Actor, key string, input SubmitAnswerInput) (AnswerView, error) {
	var out AnswerView
	if !id.Valid(key) {
		return out, fault.New(fault.Invalid, "请提供 UUID 格式的 Idempotency-Key")
	}
	if !id.Valid(input.ProblemID) || !id.Valid(input.NodeID) {
		return out, fault.New(fault.Invalid, "问题或节点标识不合法")
	}
	if s.reviewer == nil || s.reviewer.Model() == "" {
		return out, fault.New(fault.Unavailable, "平台 AI 暂未启用")
	}

	encoded, err := json.Marshal(input)
	if err != nil {
		return out, err
	}
	digest := sha256.Sum256(encoded)

	var candidate SubmissionCandidate
	var replayed *AnswerView
	err = s.store.Within(ctx, actor, func(tx Transaction) error {
		previous, err := tx.Receipt(submitAnswerCommand, key)
		if err != nil {
			return err
		}
		if previous != nil {
			if !bytes.Equal(previous.Digest, digest[:]) {
				return fault.New(fault.Conflict, "同一提交标识不能用于不同内容")
			}
			var cached AnswerView
			if err := json.Unmarshal(previous.Response, &cached); err != nil {
				return err
			}
			replayed = &cached
			return nil
		}
		candidate, err = tx.LoadSubmissionCandidate(actor.UserID, input.ProblemID, input.NodeID)
		return err
	})
	if err != nil {
		return out, err
	}
	if replayed != nil {
		return *replayed, nil
	}

	decision, err := s.reviewer.Review(ctx, candidate)
	if err != nil {
		return out, err
	}

	comparedBestID := ""
	if candidate.Problem.BestAnswerUUID != "" {
		comparedBestID = candidate.Problem.BestAnswerUUID
	}

	err = s.store.Within(ctx, actor, func(tx Transaction) error {
		var err error
		out, err = submission.Run(tx, submitAnswerCommand, key, input, func() (AnswerView, error) {
			return tx.CommitAnswer(SaveAnswerRecord{
				AnswerID:               id.New(),
				ProblemID:              candidate.Problem.UUID,
				GraphID:                candidate.Problem.GraphUUID,
				NodeID:                 candidate.Candidate.NodeID,
				ActorID:                actor.UserID,
				ExpressionSnapshot:     candidate.Candidate.ExpressionMarkdown,
				ComparedBestAnswerUUID: comparedBestID,
				ProblemVersion:         candidate.Problem.Version,
				PreviousAnswerCount:    candidate.Problem.AnswerCount,
				Decision:               decision,
				Now:                    time.Now().UTC(),
			})
		})
		return err
	})
	return out, err
}

func validateProblemFields(rawTitle, rawRule string) (string, string, error) {
	title := strings.TrimSpace(rawTitle)
	rule := strings.TrimSpace(rawRule)
	if title == "" || utf8.RuneCountInString(title) > constants.ProblemTitleLimit {
		return "", "", fault.New(fault.Invalid, fmt.Sprintf("问题标题不能为空且不能超过 %d 字", constants.ProblemTitleLimit))
	}
	if rule == "" || utf8.RuneCountInString(rule) > constants.ProblemRuleLimit {
		return "", "", fault.New(fault.Invalid, fmt.Sprintf("回应规则与评优标准不能为空且不能超过 %d 字", constants.ProblemRuleLimit))
	}
	return title, rule, nil
}

func normalizePage(page, size, defaultSize int) (int, int) {
	if page < 1 {
		page = 1
	}
	if size < 1 || size > defaultSize {
		size = defaultSize
	}
	return page, size
}
