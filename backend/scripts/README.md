# branch-brief

分支推理检查器。它把一个行动节点的完整引用范围整理成推理上下文，而不是把整张图原样交给模型。

## 用法

```bash
# 不给节点：自动选择最近的可处理终点
bun backend/scripts/branch-brief.ts --file /tmp/graph-context.json

# 指定节点：支持完整 UUID、UUID 前缀、#编号或纯编号
bun backend/scripts/branch-brief.ts \
  --file /tmp/graph-context.json \
  --node '#7' \
  --actor <当前用户 UUID>

# 从 stdin 读取
curl -s 'http://127.0.0.1:8080/api/commands/actions/context/getInfo?graphUuid=<图 UUID>' \
  | bun backend/scripts/branch-brief.ts --node <目标节点 UUID>

# 输出 JSON，交给后续推理或检查
bun backend/scripts/branch-brief.ts --file graph.json --node <UUID> --json
```

`--actor` 不传时使用目标节点的作者。

## 输出内容

- 定位：查询命中的节点、是否存在、作者、行动内容、表达和约定
- 最近可处理节点：没有被后续节点引用的终点
- 本人行动 / 他人行动：按 `authorUuid` 分开
- 有效表达：表达正文、来源节点、使用节点
- 有效约定：约定正文、来源节点、使用节点
- 直接引用：承接/合入、来源作者、约定、✓/×、失败原因
- 推理提示：他人行动、无约定自动通过、未证明满足、表达来源越界等

## 边界

这是检查工具，不是产品 API。它读取已经由服务端解析好的有效表达和约定；约定来源按主要承接链推断。
