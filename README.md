# 引序（Exec Graph）

引序是一个基于真实行动的表达与联结平台：

- **每个节点是一次真实行动**：大家在主题图（Graph）下直接记录自己实际做过的事，形成行动轨迹。
- **与 AI 对话推理出“表达”**：作者通过与 AI 对话，基于已有的行动和引用关系推理出一条表达，定义“什么是什么”——这是给行动最好的奖赏。
- **推理过程完整公开**：生成最终表达的已确认对话会被记录下来并公开可见，他人可以查看整个行动与推理过程，自己选择相信还是不相信。
- **引用代表人与人的联结**：平时大家各自沿着行动往前走，一般不会引用他人；一旦在行动节点中引用了别人的表达并亮明态度（**认可 / 质疑 / 反对**），就意味着带着真实行动与对方建立起一种联结。

详细的产品定位、接口与契约说明见 [doc/README.md](doc/README.md) 与 [doc/product-positioning.md](doc/product-positioning.md)。

## 技术栈

- **后端**（`backend/`）：Go + Gin + GORM + MySQL + Redis（支持单进程同时提供 API 与前端静态构建产物及自动 HTTPS）
- **前端**（`frontend/`）：React 19 + TypeScript + Vite + Tailwind CSS v4 + TanStack Query + Zustand + Cytoscape

## 本地开发

```sh
# 同时启动 Go 后端（127.0.0.1:8080）和 Vite 前端（localhost:5173）
./dev.sh
```

更多环境配置、数据库迁移与部署说明见 [backend/README.md](backend/README.md) 和 [doc/README.md](doc/README.md)。
