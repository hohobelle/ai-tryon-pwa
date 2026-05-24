export type RuntimeMode = "cloud";
export type TryOnStage = "source" | "mask_edit" | "tryon" | "refine" | "export";

export type TryOnProvider = "replicate" | "custom_api";
export type ArMode = "off" | "camera";

export type TryOnOptions = {
  styleStrength: number;
  fitStrength: number;
  keepPose: boolean;
  outputRatio: "1:1" | "3:4" | "4:3";
  runtimeMode: RuntimeMode;
  provider: TryOnProvider;
  cloudModel: string;
  arMode: ArMode;
};

export type TryOnRequest = {
  sessionId: string;
  personImage: string;
  clothImage: string;
  clothMask?: string;
  userApiKey?: string;
  userPrompt?: string;
  options: TryOnOptions;
};

export type TryOnResult = {
  resultImage: string;
  runtimeUsed: RuntimeMode;
  fallbackApplied: boolean;
  modelUsed: string;
};
