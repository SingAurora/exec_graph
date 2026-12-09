package problem

import (
	"context"
	"errors"
	"strings"

	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	notificationpersist "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/notification"
	"github.com/singaurora/exec-graph/backend/internal/shared/fault"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ListAnswers 分页读取问题下所有合规回答，同时按需返回当前用户最近一次未通过的提示。
func (r *Repository) ListAnswers(ctx context.Context, problemID, viewerID string, page, size int) (app.AnswerPage, error) {
	db := r.db.WithContext(ctx)
	var prob model.GraphProblem
	err := db.Table("graph_problems AS p").
		Select("p.*").
		Joins("JOIN graphs g ON g.uuid = p.graph_uuid AND g.deleted_at IS NULL").
		Where("p.uuid = ?", problemID).
		Take(&prob).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.AnswerPage{}, fault.New(fault.NotFound, "问题不存在")
	}
	if err != nil {
		return app.AnswerPage{}, err
	}

	base := db.Model(&model.ProblemAnswer{}).Where("problem_uuid = ? AND review_status = ?", problemID, app.ReviewStatusAccepted)
	var total int64
	if err := base.Count(&total).Error; err != nil {
		return app.AnswerPage{}, err
	}
	var rows []model.ProblemAnswer
	if err := base.Order("created_at DESC, id DESC").Offset((page - 1) * size).Limit(size).Find(&rows).Error; err != nil {
		return app.AnswerPage{}, err
	}

	bestMap := map[string]string{}
	if prob.BestAnswerUUID != nil {
		bestMap[prob.UUID] = *prob.BestAnswerUUID
	}
	items, err := hydrateAnswers(db, rows, bestMap, true)
	if err != nil {
		return app.AnswerPage{}, err
	}

	out := app.AnswerPage{
		Items:    items,
		Total:    total,
		Page:     page,
		PageSize: size,
		HasMore:  int64(page*size) < total,
	}

	if viewerID != "" {
		var rejected model.ProblemAnswer
		err := db.Where("problem_uuid = ? AND author_uuid = ? AND review_status = ?", problemID, viewerID, app.ReviewStatusRejected).
			Order("created_at DESC, id DESC").
			Take(&rejected).Error
		if err == nil {
			hydrated, err := hydrateAnswers(db, []model.ProblemAnswer{rejected}, bestMap, true)
			if err == nil && len(hydrated) > 0 {
				copyRejected := hydrated[0]
				out.MyRejected = &copyRejected
			}
		}
	}
	return out, nil
}

// LoadSubmissionCandidate 预读并校验问题、节点归属、非空表达以及对比擂主上下文。
func (t *problemTransaction) LoadSubmissionCandidate(actorID, problemID, nodeID string) (app.SubmissionCandidate, error) {
	var zero app.SubmissionCandidate
	prob, err := getProblemView(t.DB, problemID)
	if err != nil {
		return zero, err
	}
	candidate, err := loadCandidateNode(t.DB, nodeID)
	if err != nil {
		return zero, err
	}
	var nodeGraphUUID string
	if err := t.DB.Model(&model.ActionNode{}).Select("graph_uuid").Where("uuid = ?", nodeID).Take(&nodeGraphUUID).Error; err != nil {
		return zero, err
	}
	if nodeGraphUUID != prob.GraphUUID {
		return zero, fault.New(fault.Conflict, "所选节点不属于该问题所在行动图")
	}
	if candidate.AuthorID != actorID {
		return zero, fault.New(fault.Forbidden, "只能提交自己的节点参与问题回应")
	}
	if strings.TrimSpace(candidate.ExpressionMarkdown) == "" {
		return zero, fault.New(fault.Invalid, "请先为该节点生成非空表达后再提交评审")
	}
	if err := ensureNodeNotAcceptedForAnyProblem(t.DB, problemID, nodeID); err != nil {
		return zero, err
	}

	citations, err := loadNodeCitations(t.DB, []string{nodeID})
	if err != nil {
		return zero, err
	}

	var bestNode *app.CandidateNode
	if prob.BestNodeUUID != "" {
		loadedBest, err := loadCandidateNode(t.DB, prob.BestNodeUUID)
		if err != nil {
			return zero, err
		}
		bestNode = &loadedBest
	}

	var latestAnswer *app.AnswerView
	if prob.AnswerCount > 0 {
		var latest model.ProblemAnswer
		err := t.DB.
			Where("problem_uuid = ? AND review_status = ?", problemID, app.ReviewStatusAccepted).
			Order("created_at DESC, id DESC").
			Take(&latest).Error
		if err != nil {
			return zero, err
		}
		views, err := hydrateAnswers(t.DB, []model.ProblemAnswer{latest}, nil, false)
		if err != nil {
			return zero, err
		}
		latestAnswer = &views[0]
	}

	return app.SubmissionCandidate{
		Problem:      prob,
		BestNode:     bestNode,
		LatestAnswer: latestAnswer,
		Candidate:    candidate,
		Citations:    citations[nodeID],
	}, nil
}

// CommitAnswer 锁住问题行写入 AI 评审结果，并在超越时推进最佳代数及发送通知。
func (t *problemTransaction) CommitAnswer(record app.SaveAnswerRecord) (app.AnswerView, error) {
	if _, err := t.LockGraph(record.GraphID); err != nil {
		return app.AnswerView{}, err
	}
	var prob model.GraphProblem
	err := t.DB.Clauses(clause.Locking{Strength: "UPDATE"}).Where("uuid = ?", record.ProblemID).Take(&prob).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.AnswerView{}, fault.New(fault.NotFound, "问题不存在")
	}
	if err != nil {
		return app.AnswerView{}, err
	}
	currentBest := ""
	if prob.BestAnswerUUID != nil {
		currentBest = *prob.BestAnswerUUID
	}
	if prob.Version != record.ProblemVersion || currentBest != record.ComparedBestAnswerUUID || prob.AnswerCount != record.PreviousAnswerCount {
		return app.AnswerView{}, fault.New(fault.Conflict, "评审期间规则或回答已更新，请重新提交评审")
	}

	if err := ensureNodeNotAcceptedForAnyProblem(t.DB, record.ProblemID, record.NodeID); err != nil {
		return app.AnswerView{}, err
	}

	status := app.ReviewStatusRejected
	bestGen := uint32(0)
	becomesBest := false
	if record.Decision.Compliant {
		status = app.ReviewStatusAccepted
		becomesBest = prob.AnswerCount == 0 || prob.BestAnswerUUID == nil || record.Decision.BetterThanBest
		if becomesBest {
			bestGen = prob.BestGeneration + 1
		}
	}

	var prevBestAuthor string
	if becomesBest && prob.BestAnswerUUID != nil && *prob.BestAnswerUUID != "" {
		var prev model.ProblemAnswer
		if err := t.DB.Select("author_uuid").Where("uuid = ?", *prob.BestAnswerUUID).Take(&prev).Error; err == nil {
			prevBestAuthor = prev.AuthorUUID
		}
	}

	var comparedPtr *string
	if record.ComparedBestAnswerUUID != "" {
		value := record.ComparedBestAnswerUUID
		comparedPtr = &value
	}
	row := model.ProblemAnswer{
		UUID:                    record.AnswerID,
		ProblemUUID:             record.ProblemID,
		GraphUUID:               record.GraphID,
		NodeUUID:                record.NodeID,
		AuthorUUID:              record.ActorID,
		ExpressionSnapshot:      record.ExpressionSnapshot,
		ReviewStatus:            status,
		ReviewSummary:           record.Decision.Summary,
		ReviewReasoningMarkdown: record.Decision.ReasoningMarkdown,
		ReviewModel:             record.Decision.Model,
		ComparedBestAnswerUUID:  comparedPtr,
		BestGeneration:          bestGen,
		CreatedAt:               record.Now,
	}
	if err := t.DB.Create(&row).Error; err != nil {
		return app.AnswerView{}, err
	}

	bestMap := map[string]string{}
	if prob.BestAnswerUUID != nil {
		bestMap[prob.UUID] = *prob.BestAnswerUUID
	}
	if status == app.ReviewStatusAccepted {
		updates := map[string]any{
			"answer_count":     prob.AnswerCount + 1,
			"last_activity_at": record.Now,
			"updated_at":       record.Now,
		}
		if becomesBest {
			updates["best_answer_uuid"] = record.AnswerID
			updates["best_node_uuid"] = record.NodeID
			updates["best_generation"] = bestGen
			bestMap[prob.UUID] = record.AnswerID
		}
		if err := t.DB.Model(&model.GraphProblem{}).Where("uuid = ?", prob.UUID).Updates(updates).Error; err != nil {
			return app.AnswerView{}, err
		}
		if err := notificationpersist.WriteProblemAnswer(t.DB, prob, row); err != nil {
			return app.AnswerView{}, err
		}
		if becomesBest && prevBestAuthor != "" {
			if err := notificationpersist.WriteProblemBestReplaced(
				t.DB,
				prevBestAuthor,
				record.ActorID,
				record.GraphID,
				prob.UUID,
				record.NodeID,
				prob.Title,
				record.Decision.Summary,
				bestGen,
			); err != nil {
				return app.AnswerView{}, err
			}
		}
	}

	views, err := hydrateAnswers(t.DB, []model.ProblemAnswer{row}, bestMap, true)
	if err != nil {
		return app.AnswerView{}, err
	}
	return views[0], nil
}

func loadCandidateNode(db *gorm.DB, nodeID string) (app.CandidateNode, error) {
	var node model.ActionNode
	err := db.Where("uuid = ?", nodeID).Take(&node).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return app.CandidateNode{}, fault.New(fault.NotFound, "行动节点不存在")
	}
	if err != nil {
		return app.CandidateNode{}, err
	}
	var state model.DocumentState
	expressionMarkdown := ""
	err = db.Where("node_uuid = ? AND kind = ?", nodeID, "expression").Take(&state).Error
	if err == nil && state.EffectiveVersionUUID != nil {
		var version model.DocumentVersion
		if err := db.Where("uuid = ?", *state.EffectiveVersionUUID).Take(&version).Error; err == nil && version.Mode == "update" {
			expressionMarkdown = version.Markdown
		}
	}
	profiles, err := loadProfiles(db, []string{node.AuthorUUID})
	if err != nil {
		return app.CandidateNode{}, err
	}
	authorName := node.AuthorUUID
	if p := profiles[node.AuthorUUID]; p != nil && p.Name != "" {
		authorName = p.Name
	}
	return app.CandidateNode{
		NodeID:             node.UUID,
		NodeCode:           node.Code,
		NodeNumber:         node.NodeNumber,
		AuthorID:           node.AuthorUUID,
		AuthorName:         authorName,
		ActionMarkdown:     node.ObjectiveMarkdown,
		ExpressionTitle:    node.ExpressionTitle,
		ExpressionMarkdown: expressionMarkdown,
	}, nil
}

func hydrateAnswers(db *gorm.DB, rows []model.ProblemAnswer, bestByProblem map[string]string, includeCitations bool) ([]app.AnswerView, error) {
	if len(rows) == 0 {
		return []app.AnswerView{}, nil
	}
	nodeIDs := make([]string, 0, len(rows))
	userIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		nodeIDs = append(nodeIDs, row.NodeUUID)
		userIDs = append(userIDs, row.AuthorUUID)
	}
	nodeIDs = uniqueStrings(nodeIDs)

	var nodes []model.ActionNode
	if err := db.Select("uuid", "node_code", "node_number", "expression_title").Where("uuid IN ?", nodeIDs).Find(&nodes).Error; err != nil {
		return nil, err
	}
	nodeByID := make(map[string]model.ActionNode, len(nodes))
	for _, node := range nodes {
		nodeByID[node.UUID] = node
	}

	profiles, err := loadProfiles(db, userIDs)
	if err != nil {
		return nil, err
	}

	citationsByNode := map[string][]app.CitationSummary{}
	if includeCitations {
		citationsByNode, err = loadNodeCitations(db, nodeIDs)
		if err != nil {
			return nil, err
		}
	}

	out := make([]app.AnswerView, 0, len(rows))
	for _, row := range rows {
		node := nodeByID[row.NodeUUID]
		cites := citationsByNode[row.NodeUUID]
		if cites == nil {
			cites = []app.CitationSummary{}
		}
		compared := ""
		if row.ComparedBestAnswerUUID != nil {
			compared = *row.ComparedBestAnswerUUID
		}
		out = append(out, app.AnswerView{
			UUID:                    row.UUID,
			ProblemUUID:             row.ProblemUUID,
			GraphUUID:               row.GraphUUID,
			NodeUUID:                row.NodeUUID,
			NodeCode:                node.Code,
			NodeNumber:              node.NodeNumber,
			AuthorUUID:              row.AuthorUUID,
			Author:                  profiles[row.AuthorUUID],
			ExpressionTitle:         node.ExpressionTitle,
			ExpressionSnapshot:      row.ExpressionSnapshot,
			Citations:               cites,
			ReviewStatus:            row.ReviewStatus,
			ReviewSummary:           row.ReviewSummary,
			ReviewReasoningMarkdown: row.ReviewReasoningMarkdown,
			ReviewModel:             row.ReviewModel,
			ComparedBestAnswerUUID:  compared,
			BestGeneration:          row.BestGeneration,
			IsCurrentBest:           bestByProblem[row.ProblemUUID] == row.UUID,
			CreatedAt:               timezone.InChina(row.CreatedAt),
		})
	}
	return out, nil
}

func loadNodeCitations(db *gorm.DB, nodeIDs []string) (map[string][]app.CitationSummary, error) {
	out := make(map[string][]app.CitationSummary, len(nodeIDs))
	if len(nodeIDs) == 0 {
		return out, nil
	}
	var refs []model.ActionReference
	if err := db.Where("target_node_uuid IN ? AND kind = ?", nodeIDs, "citation").Order("id").Find(&refs).Error; err != nil {
		return nil, err
	}
	if len(refs) == 0 {
		return out, nil
	}
	sourceIDs := make([]string, 0, len(refs))
	for _, ref := range refs {
		sourceIDs = append(sourceIDs, ref.SourceNodeUUID)
	}
	sourceIDs = uniqueStrings(sourceIDs)
	var sources []model.ActionNode
	if err := db.Select("uuid", "node_code", "node_number", "author_uuid").Where("uuid IN ?", sourceIDs).Find(&sources).Error; err != nil {
		return nil, err
	}
	sourceByID := make(map[string]model.ActionNode, len(sources))
	authorIDs := make([]string, 0, len(sources))
	for _, src := range sources {
		sourceByID[src.UUID] = src
		authorIDs = append(authorIDs, src.AuthorUUID)
	}
	profiles, err := loadProfiles(db, authorIDs)
	if err != nil {
		return nil, err
	}
	for _, ref := range refs {
		src := sourceByID[ref.SourceNodeUUID]
		opinion := ""
		if ref.Opinion != nil {
			opinion = *ref.Opinion
		}
		out[ref.TargetNodeUUID] = append(out[ref.TargetNodeUUID], app.CitationSummary{
			SourceNodeUUID:   ref.SourceNodeUUID,
			SourceNodeCode:   src.Code,
			SourceNodeNumber: src.NodeNumber,
			SourceAuthor:     profiles[src.AuthorUUID],
			Stance:           ref.Stance,
			Opinion:          opinion,
			Snapshot:         ref.Snapshot,
		})
	}
	return out, nil
}

func ensureNodeNotAcceptedForAnyProblem(db *gorm.DB, problemID, nodeID string) error {
	var existing model.ProblemAnswer
	err := db.Select("problem_uuid").
		Where("node_uuid = ? AND review_status = ?", nodeID, app.ReviewStatusAccepted).
		Take(&existing).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil
	}
	if err != nil {
		return err
	}
	if existing.ProblemUUID == problemID {
		return fault.New(fault.Conflict, "该节点已作为有效回答提交过此问题")
	}
	return fault.New(fault.Conflict, "该表达已关联其他问题，每条表达最多关联一个问题")
}
