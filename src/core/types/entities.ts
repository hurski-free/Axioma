export interface MacroDef {
  name: string;
  args: string[];
  expr: string; // pure arithmetic (+, -, *, /, parentheses, and argument names)
}

export interface ParamDef {
  name: string;
  initial: string | number;
  formula: string;
  muted?: boolean;
}

export interface BlockBlueprint {
  id: string;
  name: string;
  params: ParamDef[]; // exposed externally as InstanceName.paramName
}

export interface BlockInstance {
  instanceName: string;
  blueprintId: string;
  initialOverrides?: Record<string, string | number>; // per-instance t=0 overrides
  muted?: boolean;
}

export type ArtifactItem =
  | ({ kind: 'param' } & ParamDef)
  | ({ kind: 'block' } & BlockInstance);

export interface FieldDef {
  name: string;
  targetParam: string; // receiver parameter name where delta is accumulated
  formula: string;     // supports self.<param> (field owner) and target.<param> (receiver)
  cutoffExpr?: string;
  cutoffThreshold?: string | number;
  muted?: boolean;
}

export interface LensProfile {
  name: string;
  r: string;
  g: string;
  b: string;
  muted?: boolean;
}

export interface SpawnPayload {
  templateArtifactId: string;
  initBindings: Record<string, string>; // supports self.<param> and target.<param>
}

export interface SpawnRule {
  id: string;
  conditionExpr: string; // triggers when > 0 (evaluated over self)
  payloads: SpawnPayload[];
  muted?: boolean;
}

export interface AbsorbRule {
  id: string;
  // Target must possess all listed fundamental parameters to interact (otherwise transparent)
  requiredTargetParams: string[];
  conditionExpr: string;      // overlap / wave-function condition > 0 (self & target)
  destroySelf?: boolean;      // if true, absorber is also destroyed (annihilation / fusion)
  absorberEffects?: Record<string, string>; // updates to self parameters upon absorption
  spawns?: SpawnPayload[];    // 0, 1, or multiple spawned particles
  muted?: boolean;
}

export interface DestroyRule {
  id: string;
  conditionExpr: string; // destroys self when > 0
  muted?: boolean;
}

export interface LifecycleRules {
  spawns: SpawnRule[];
  absorbs: AbsorbRule[];
  destroys: DestroyRule[];
}


export interface ArtifactSpec {
  id: string;
  items: ArtifactItem[]; // unified top-down priority list of parameters and blocks
  fields: FieldDef[];
  positionBindings: { x?: string; y?: string; z?: string };
  lenses: LensProfile[];
  muted?: boolean;
  lifecycle?: LifecycleRules;
}
