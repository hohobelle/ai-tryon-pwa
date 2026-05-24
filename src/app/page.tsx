"use client";

import { useRef, useState } from "react";
import { MaskEditor } from "@/components/mask-editor";
import type { RuntimeMode, TryOnOptions, TryOnProvider, TryOnStage } from "@/lib/types";

type TryOnApiResponse = {
  result_image_url: string;
  runtime_used: RuntimeMode;
  fallback_applied: boolean;
  model_used?: string;
};

const CLOUD_MODELS = [
  { value: "nano-banana2-1k", label: "Nano-Banana2-1k", provider: "custom_api" as TryOnProvider },
  { value: "gpt-image2-1k", label: "GPT-Image2-1k", provider: "custom_api" as TryOnProvider },
  { value: "gpt-image-2", label: "gpt-image-2", provider: "custom_api" as TryOnProvider },
  { value: "gemini-3-pro-preview", label: "gemini-3-pro-preview", provider: "custom_api" as TryOnProvider },
];

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function PreviewCard({ title, image, placeholder }: { title: string; image: string; placeholder: string }) {
  return (
    <div className="preview-card">
      <p className="preview-title">{title}</p>
      <div className="preview-body">
        {image ? <img src={image} alt={title} className="preview-image" /> : <p className="preview-placeholder">{placeholder}</p>}
      </div>
    </div>
  );
}

function OverlapCompareCard({ beforeImage, afterImage }: { beforeImage: string; afterImage: string }) {
  const [ratio, setRatio] = useState(50);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [dragging, setDragging] = useState(false);

  const applyCenterSnap = (value: number) => {
    const snapRange = 2.5;
    if (Math.abs(value - 50) <= snapRange) return 50;
    return value;
  };

  const updateRatioByClientX = (clientX: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(0, Math.min(100, raw));
    setRatio(applyCenterSnap(clamped));
  };

  return (
    <div className="preview-card compare-card">
      <p className="preview-title">结果图（左右滑动对比）</p>
      <div
        ref={wrapRef}
        className={`compare-wrap ${dragging ? "compare-wrap-dragging" : ""}`}
        onMouseDown={(e) => { setDragging(true); updateRatioByClientX(e.clientX); }}
        onMouseMove={(e) => { if (dragging) updateRatioByClientX(e.clientX); }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
        onTouchStart={(e) => { setDragging(true); updateRatioByClientX(e.touches[0].clientX); }}
        onTouchMove={(e) => updateRatioByClientX(e.touches[0].clientX)}
        onTouchEnd={() => setDragging(false)}
      >
        <img src={afterImage} alt="after" className="compare-image compare-image-base" />
        <div className="compare-overlay" style={{ width: `${ratio}%` }}>
          <img src={beforeImage} alt="before" className="compare-image compare-image-top" />
        </div>
        <div className="compare-divider" style={{ left: `${ratio}%` }}>
          <div className="compare-handle">⇆</div>
        </div>
        <span className="tag-left">左：原图</span>
        <span className="tag-right">右：结果</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={ratio}
        onChange={(e) => setRatio(Number(e.target.value))}
        className="compare-slider"
      />
      <p className="compare-labels"><span>向左看原图</span><span>向右看结果</span></p>
    </div>
  );
}

const FIXED_SESSION_ID = "11111111-1111-4111-8111-111111111111";

export default function HomePage() {
  const [sessionId] = useState(FIXED_SESSION_ID);
  const [stage, setStage] = useState<TryOnStage>("source");
  const [personImage, setPersonImage] = useState("");
  const [personPreviewImage, setPersonPreviewImage] = useState("");
  const [clothImage, setClothImage] = useState("");
  const [clothMask, setClothMask] = useState("");
  const [resultImage, setResultImage] = useState("");
  const [status, setStatus] = useState("上传后可直接在右侧预览区看到图片");
  const [editingPersonMask, setEditingPersonMask] = useState(false);
  const [personFileName, setPersonFileName] = useState("");
  const [clothFileName, setClothFileName] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [userApiKey, setUserApiKey] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [extraPrompt, setExtraPrompt] = useState("");

  const [options, setOptions] = useState<TryOnOptions>({
    styleStrength: 0.56,
    fitStrength: 0.62,
    keepPose: true,
    outputRatio: "3:4",
    runtimeMode: "cloud",
    provider: "custom_api",
    cloudModel: "gpt-image-2",
    arMode: "off",
  });

  const readyToRun = Boolean(personImage && clothImage && userApiKey.trim());

  const onUpload = async (file: File | null, target: "person" | "cloth") => {
    if (!file) return;
    const data = await fileToDataUrl(file);
    if (target === "person") {
      setPersonImage(data);
      setPersonFileName(file.name);
    } else {
      setClothImage(data);
      setClothFileName(file.name);
    }
  };

  const runTryOn = async (override?: { mask?: string }) => {
    if (!personImage || !clothImage) {
      setStatus("请先上传人物照和服装参考图");
      return;
    }
    if (!userApiKey.trim()) {
      setStatus("请先填写 API Key 才能连接模型");
      return;
    }

    setStage("tryon");
    setIsGenerating(true);
    setStatus("正在连接 API 换装，请稍候...");

    let response: Response;
    try {
      response = await fetch("/api/tryon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId,
          person_image: personImage,
          cloth_image: clothImage,
          cloth_mask: (override?.mask ?? clothMask) || undefined,
          user_api_key: userApiKey.trim(),
          user_prompt: extraPrompt.trim() || undefined,
          options,
        }),
      });
    } catch {
      setIsGenerating(false);
      setStatus("网络连接失败，请检查网络后重试");
      return;
    }

    if (!response.ok) {
      setIsGenerating(false);
      const failed = (await response.json().catch(() => null)) as { error?: string } | null;
      setStatus(failed?.error ? `换装失败：${failed.error}` : "换装失败，请稍后重试");
      return;
    }

    const data = (await response.json()) as TryOnApiResponse;
    setIsGenerating(false);
    setResultImage(data.result_image_url);
    setStage("refine");

    const modelLabel = data.model_used ? `（模型：${data.model_used}）` : "";
    setStatus(`换装完成：API${modelLabel}`);
  };

  const extractMask = async (selection: {
    width: number;
    height: number;
    strokes: { points: { x: number; y: number }[]; brushSize: number; mode: "draw" | "erase" }[];
    previewImage: string;
  }, target: "person" | "cloth") => {
    setStatus(target === "person" ? "正在提取人物替换区域遮罩..." : "正在提取服装区域蒙版...");

    const response = await fetch("/api/extract-cloth-mask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cloth_reference_image: target === "person" ? personImage : clothImage, user_selection: selection }),
    });

    if (!response.ok) {
      const err = (await response.json().catch(() => null)) as { error?: string } | null;
      setStatus(err?.error ? `蒙版提取失败：${err.error}` : "蒙版提取失败，请重试");
      return;
    }

    const data = (await response.json()) as { mask_image: string };
    setClothMask(data.mask_image);
    if (target === "person") setPersonPreviewImage(selection.previewImage);
    setStage("source");
    setEditingPersonMask(false);
    setStatus(target === "person" ? "人物区域遮罩提取成功，正在自动换装..." : "蒙版提取成功，正在自动换装...");
    await runTryOn({ mask: data.mask_image });
  };

  const cleanupSession = async () => {
    await fetch("/api/session/cleanup", { method: "POST" });
    setPersonImage("");
    setPersonPreviewImage("");
    setClothImage("");
    setClothMask("");
    setResultImage("");
    setPersonFileName("");
    setClothFileName("");
    setStage("source");
    setIsGenerating(false);
    setStatus("已清空页面数据。服务端不保留任何生成记录。");
  };

  const onCloudModelChange = (value: string) => {
    const selected = CLOUD_MODELS.find((m) => m.value === value) ?? CLOUD_MODELS[0];
    setOptions((prev) => ({ ...prev, provider: selected.provider, cloudModel: selected.value }));
  };

  return (
    <main className="tryon-layout">
      <aside className="control-panel">
        <div className="panel-head"><h1>TryOn Lab</h1><p>上传完成后右侧实时展示。生成后即删，不保留记录。</p></div>

        <section className="control-card">
          <h2>上传素材</h2>
          <label className="upload-box"><span>上传人物照（全身/半身）</span><input type="file" accept="image/*" onChange={(e) => onUpload(e.target.files?.[0] ?? null, "person")} /><small>{personFileName || "未选择文件"}</small></label>
          <label className="upload-box"><span>上传服装参考图</span><input type="file" accept="image/*" onChange={(e) => onUpload(e.target.files?.[0] ?? null, "cloth")} /><small>{clothFileName || "未选择文件"}</small></label>
          <div className="toggle-row">
            <button type="button" className={editingPersonMask ? "chip chip-active" : "chip"} onClick={() => { setEditingPersonMask(true); setStage("mask_edit"); }} disabled={!personImage}>手动涂抹替换区域</button>
          </div>
          <label className="select-box">
            <span>额外文字描述（可选）</span>
            <textarea className="prompt-input" rows={3} value={extraPrompt} onChange={(e) => setExtraPrompt(e.target.value)} placeholder="例如：改成白色学院风上衣，保留衣服褶皱和阴影细节" />
          </label>
          {clothMask ? <small className="mask-tip">已生成遮罩：本次换装将优先按你涂抹区域替换</small> : null}
        </section>

        {stage === "mask_edit" && editingPersonMask && personImage ? <MaskEditor imageDataUrl={personImage} onSubmit={(selection) => extractMask(selection, "person")} /> : null}
        {stage === "mask_edit" && !editingPersonMask && clothImage ? <MaskEditor imageDataUrl={clothImage} onSubmit={(selection) => extractMask(selection, "cloth")} /> : null}

        <section className="control-card">
          <h2>API 连接</h2>
          <label className="select-box">
            <span>用户 API Key（必填）</span>
            <div className="api-key-row">
              <input className="api-key-input" type={showKey ? "text" : "password"} value={userApiKey} onChange={(e) => setUserApiKey(e.target.value)} placeholder="请填写你的 API Key" />
              <button type="button" className="chip" onClick={() => setShowKey((v) => !v)}>{showKey ? "隐藏" : "显示"}</button>
            </div>
          </label>
          <p className="hint">只有填写 API Key 后，才能调用换装模型。</p>
        </section>

        <section className="control-card">
          <h2>模型选择</h2>
          <label className="select-box"><span>API 提供方 / 模型</span><select value={options.cloudModel} onChange={(e) => onCloudModelChange(e.target.value)}>{CLOUD_MODELS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select></label>
          <p className="hint">当前仅支持 API 换装模式。</p>
        </section>

        <section className="control-card">
          <h2>参数</h2>
          <label>风格强度 {options.styleStrength.toFixed(2)}<input type="range" min={0} max={1} step={0.01} value={options.styleStrength} onChange={(e) => setOptions((prev) => ({ ...prev, styleStrength: Number(e.target.value) }))} /></label>
          <label>贴合度 {options.fitStrength.toFixed(2)}<input type="range" min={0} max={1} step={0.01} value={options.fitStrength} onChange={(e) => setOptions((prev) => ({ ...prev, fitStrength: Number(e.target.value) }))} /></label>
          <label className="check"><input type="checkbox" checked={options.keepPose} onChange={(e) => setOptions((prev) => ({ ...prev, keepPose: e.target.checked }))} />保留体型/姿势</label>
          <div className="toggle-row">{(["3:4", "1:1", "4:3"] as const).map((ratio) => <button key={ratio} type="button" className={options.outputRatio === ratio ? "chip chip-active" : "chip"} onClick={() => setOptions((prev) => ({ ...prev, outputRatio: ratio }))}>比例 {ratio}</button>)}</div>
          <div className="action-row"><button type="button" className="btn-primary" disabled={!readyToRun || isGenerating} onClick={() => void runTryOn()}>{isGenerating ? "生成中..." : "开始换装"}</button><button type="button" className="btn-secondary" onClick={cleanupSession}>清空页面数据</button></div>
          <p className="status">{status}</p>
        </section>
      </aside>

      <section className="preview-panel">
        <h2>支持输入真人服饰图进行模特试衣</h2>
        <div className="preview-grid">
          <PreviewCard title="真人服饰图" image={personPreviewImage || personImage} placeholder="上传人物照后显示" />
          <PreviewCard title="模特图（参考）" image={clothImage} placeholder="上传服装参考图后显示" />
          <PreviewCard title="结果图" image={resultImage} placeholder="点击开始换装后显示" />
        </div>
        {personImage && resultImage ? <OverlapCompareCard beforeImage={personPreviewImage || personImage} afterImage={resultImage} /> : null}
        <p className="privacy-note">隐私策略：生成后即删，不保存图片和结果记录。</p>
      </section>
    </main>
  );
}
