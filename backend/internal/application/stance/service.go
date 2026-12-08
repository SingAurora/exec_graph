package stance

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/singaurora/exec-graph/backend/internal/application/identity"
	"github.com/singaurora/exec-graph/backend/internal/shared/constants"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/id"
)

// Service 提供表达下任意人轻表态的列表查询、发表/修改与撤回用例。
type Service struct{ store Store }

// New 注入表态仓储。
func New(store Store) *Service { return &Service{store: store} }

// List 返回指定节点表达下的全部表态与分态统计。
func (s *Service) List(ctx context.Context, nodeID string) (ListView, error) {
	var out ListView
	if !id.Valid(nodeID) {
		return out, fault.New(fault.Invalid, "节点标识不合法")
	}
	err := s.store.Read(ctx, func(tx Transaction) error {
		if _, err := tx.Target(nodeID); err != nil {
			return err
		}
		var err error
		out, err = tx.List(nodeID)
		return err
	})
	return out, err
}

// Set 为当前登录用户在指定表达下保存认可、质疑或反对态度及可选说明；不允许对自己的表达表态。
func (s *Service) Set(ctx context.Context, actor identity.Actor, input SetInput) (ListView, error) {
	var out ListView
	if !id.Valid(input.NodeID) {
		return out, fault.New(fault.Invalid, "节点标识不合法")
	}
	if input.Stance != "adopt" && input.Stance != "doubt" && input.Stance != "reject" {
		return out, fault.New(fault.Invalid, "表态类型只能是 adopt、doubt 或 reject")
	}
	opinion := strings.TrimSpace(input.Opinion)
	if utf8.RuneCountInString(opinion) > constants.ExpressionStanceOpinionLimit {
		return out, fault.New(fault.Invalid, fmt.Sprintf("表态说明不能超过 %d 字", constants.ExpressionStanceOpinionLimit))
	}
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		target, err := tx.Target(input.NodeID)
		if err != nil {
			return err
		}
		if !target.HasExpression {
			return fault.New(fault.Conflict, "该节点暂无可表态的表达")
		}
		if target.AuthorID == actor.UserID {
			return fault.New(fault.Forbidden, "不能对自己的表达表态")
		}
		if err := tx.Upsert(target.GraphID, target.NodeID, actor.UserID, input.Stance, opinion, time.Now().UTC()); err != nil {
			return err
		}
		out, err = tx.List(target.NodeID)
		return err
	})
	return out, err
}

// Delete 撤回当前登录用户对指定表达的表态；若用户自己的表达仍引用该表达则禁止撤回。
func (s *Service) Delete(ctx context.Context, actor identity.Actor, input DeleteInput) (ListView, error) {
	var out ListView
	if !id.Valid(input.NodeID) {
		return out, fault.New(fault.Invalid, "节点标识不合法")
	}
	err := s.store.Within(ctx, actor, func(tx Transaction) error {
		target, err := tx.Target(input.NodeID)
		if err != nil {
			return err
		}
		cited, err := tx.HasUserCitation(target.GraphID, target.NodeID, actor.UserID)
		if err != nil {
			return err
		}
		if cited {
			return fault.New(fault.Conflict, "你的表达已引用这条表达，无法撤回表态；请先修改相关表达移除引用")
		}
		if err := tx.Remove(target.NodeID, actor.UserID); err != nil {
			return err
		}
		out, err = tx.List(target.NodeID)
		return err
	})
	return out, err
}
