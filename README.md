# TryOn Lab (MVP)

免费个人范围使用的免安装 AI 换装 PWA。

## 已实现
- PWA 安装能力（manifest + service worker）
- 上传人物照（全身/半身）和服装参考图
- 服装参考图为“穿在人身上”时的手动框选/涂抹蒙版流程
- 统一阶段流转：source -> mask_edit -> tryon -> refine -> export
- POST /api/tryon
- POST /api/extract-cloth-mask
- POST /api/session/cleanup
- 会话图片内存存储 + TTL 自动清理（30 分钟）+ 手动删除

## Replicate 云端模型接入
在项目根目录创建 `.env.local`：

```bash
REPLICATE_API_TOKEN=你的token
REPLICATE_TRYON_MODEL=cuuupid/idm-vton
REPLICATE_TRYON_CATEGORY=upper_body
```

说明：
- 云端模式已默认接入 Replicate。
- 当前默认上装场景（`upper_body`）。
- 云端失败会自动降级到本地模式。

## 快速开始
1. `npm install`
2. 配置 `.env.local`
3. `npm run dev`
4. 打开 `http://localhost:3000`

## 关键文件
- `src/lib/tryon-service.ts`：云端/本地双模式与自动降级
- `src/app/api/tryon/route.ts`：换装接口
- `src/components/mask-editor.tsx`：手动框选蒙版
