package problem

import (
	"strings"

	"github.com/singaurora/exec-graph/backend/internal/application/catalogue"
	app "github.com/singaurora/exec-graph/backend/internal/application/problem"
	mediacatalogue "github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/catalogue"
	"github.com/singaurora/exec-graph/backend/internal/infrastructure/persistence/model"
	"github.com/singaurora/exec-graph/backend/internal/shared/timezone"
	"gorm.io/gorm"
)

func hydrateProblems(db *gorm.DB, rows []model.GraphProblem, includeCitations bool) ([]app.ProblemView, error) {
	if len(rows) == 0 {
		return []app.ProblemView{}, nil
	}
	userIDs := make([]string, 0, len(rows)*2)
	bestAnswerIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		userIDs = append(userIDs, row.AuthorUUID)
		if row.BestAnswerUUID != nil && *row.BestAnswerUUID != "" {
			bestAnswerIDs = append(bestAnswerIDs, *row.BestAnswerUUID)
		}
	}

	bestByID := map[string]app.AnswerView{}
	if len(bestAnswerIDs) > 0 {
		var bestRows []model.ProblemAnswer
		if err := db.Where("uuid IN ?", bestAnswerIDs).Find(&bestRows).Error; err != nil {
			return nil, err
		}
		hydratedBest, err := hydrateAnswers(db, bestRows, map[string]string{}, includeCitations)
		if err != nil {
			return nil, err
		}
		for _, item := range hydratedBest {
			item.IsCurrentBest = true
			bestByID[item.UUID] = item
		}
	}

	profiles, err := loadProfiles(db, userIDs)
	if err != nil {
		return nil, err
	}

	graphIDs := make([]string, 0, len(rows))
	problemIDs := make([]string, 0, len(rows))
	for _, row := range rows {
		graphIDs = append(graphIDs, row.GraphUUID)
		problemIDs = append(problemIDs, row.UUID)
	}
	graphTitleByID, err := loadGraphTitles(db, graphIDs)
	if err != nil {
		return nil, err
	}
	followerCounts, err := loadProblemFollowerCounts(db, problemIDs)
	if err != nil {
		return nil, err
	}

	out := make([]app.ProblemView, 0, len(rows))
	for _, row := range rows {
		kind := row.Kind
		if kind != app.KindDiscuss {
			kind = app.KindDefine
		}
		view := app.ProblemView{
			UUID:           row.UUID,
			GraphUUID:      row.GraphUUID,
			GraphTitle:     graphTitleByID[row.GraphUUID],
			AuthorUUID:     row.AuthorUUID,
			Author:         profiles[row.AuthorUUID],
			Kind:           kind,
			Title:          row.Title,
			RuleText:       row.RuleText,
			BestGeneration: row.BestGeneration,
			AnswerCount:    row.AnswerCount,
			FollowerCount:  followerCounts[row.UUID],
			Version:        row.Version,
			LastActivityAt: timezone.InChina(row.LastActivityAt),
			CreatedAt:      timezone.InChina(row.CreatedAt),
			UpdatedAt:      timezone.InChina(row.UpdatedAt),
		}
		if row.BestAnswerUUID != nil {
			view.BestAnswerUUID = *row.BestAnswerUUID
			if best, ok := bestByID[*row.BestAnswerUUID]; ok {
				copyBest := best
				view.BestAnswer = &copyBest
			}
		}
		if row.BestNodeUUID != nil {
			view.BestNodeUUID = *row.BestNodeUUID
		}
		out = append(out, view)
	}
	return out, nil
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

	var exprs []model.Expression
	if err := db.Select("uuid", "title").Where("uuid IN ?", nodeIDs).Find(&exprs).Error; err != nil {
		return nil, err
	}
	exprByID := make(map[string]model.Expression, len(exprs))
	for _, expr := range exprs {
		exprByID[expr.UUID] = expr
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
		expr := exprByID[row.NodeUUID]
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
			AuthorUUID:              row.AuthorUUID,
			Author:                  profiles[row.AuthorUUID],
			ExpressionTitle:         expr.Title,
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
	var refs []model.ExpressionCitation
	if err := db.Where("target_expression_uuid IN ?", nodeIDs).Order("id").Find(&refs).Error; err != nil {
		return nil, err
	}
	if len(refs) == 0 {
		return out, nil
	}
	sourceIDs := make([]string, 0, len(refs))
	for _, ref := range refs {
		sourceIDs = append(sourceIDs, ref.SourceExpressionUUID)
	}
	sourceIDs = uniqueStrings(sourceIDs)
	var sources []model.Expression
	if err := db.Select("uuid", "author_uuid", "title", "markdown").Where("uuid IN ?", sourceIDs).Find(&sources).Error; err != nil {
		return nil, err
	}
	sourceByID := make(map[string]model.Expression, len(sources))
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
		src := sourceByID[ref.SourceExpressionUUID]
		out[ref.TargetExpressionUUID] = append(out[ref.TargetExpressionUUID], app.CitationSummary{
			SourceNodeUUID: ref.SourceExpressionUUID,
			SourceTitle:    src.Title,
			SourceAuthor:   profiles[src.AuthorUUID],
			Stance:         ref.Stance,
			Opinion:        ref.Opinion,
			Snapshot:       src.Markdown,
		})
	}
	return out, nil
}

func loadProblemFollowerCounts(db *gorm.DB, problemIDs []string) (map[string]int64, error) {
	ids := uniqueStrings(problemIDs)
	out := make(map[string]int64, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	type followStat struct {
		ProblemUUID string
		Count       int64
	}
	var stats []followStat
	if err := db.Table("problem_follows").
		Select("problem_uuid, COUNT(*) AS count").
		Where("problem_uuid IN ?", ids).
		Group("problem_uuid").
		Scan(&stats).Error; err != nil {
		return nil, err
	}
	for _, stat := range stats {
		out[stat.ProblemUUID] = stat.Count
	}
	return out, nil
}

func loadProfiles(db *gorm.DB, rawIDs []string) (map[string]*catalogue.ProfileView, error) {
	ids := uniqueStrings(rawIDs)
	out := make(map[string]*catalogue.ProfileView, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	var users []model.User
	if err := db.Where("uuid IN ?", ids).Find(&users).Error; err != nil {
		return nil, err
	}
	for _, user := range users {
		avatar := ""
		if u := mediacatalogue.MediaURL(user.AvatarAssetUUID); u != nil {
			avatar = *u
		}
		out[user.UUID] = &catalogue.ProfileView{ID: user.UUID, Name: user.Name, Avatar: avatar}
	}
	return out, nil
}

func uniqueStrings(values []string) []string {
	seen := make(map[string]bool, len(values))
	out := make([]string, 0, len(values))
	for _, value := range values {
		if value == "" || seen[value] {
			continue
		}
		seen[value] = true
		out = append(out, value)
	}
	return out
}

func loadGraphTitles(db *gorm.DB, rawIDs []string) (map[string]string, error) {
	ids := uniqueStrings(rawIDs)
	out := make(map[string]string, len(ids))
	if len(ids) == 0 {
		return out, nil
	}
	var graphs []model.Graph
	if err := db.Select("uuid", "title").Where("uuid IN ?", ids).Find(&graphs).Error; err != nil {
		return nil, err
	}
	for _, graph := range graphs {
		out[graph.UUID] = graph.Title
	}
	return out, nil
}

var likeEscaper = strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`)

func escapeLike(value string) string {
	return likeEscaper.Replace(value)
}
