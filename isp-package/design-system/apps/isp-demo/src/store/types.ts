export type NodeId = 'toc' | 'shell' | 'prodCode' | 'qcCode' | 'prodResult' | 'qcResult' | 'pkg';
/** 存储状态；empty 的展示状态（ready / todo）由上游是否全部 locked 派生，不存储 */
export type NodeStatus = 'empty' | 'locked' | 'stale' | 'running' | 'review';
export type Disp = 'locked' | 'ready' | 'stale' | 'todo' | 'running' | 'review';
export type Loop = 'A' | 'B';
export type Rec<T> = Record<NodeId, T>;

/** n 是内部序号（不显示）；label 是上传时用户填写的版本号 */
export interface CodePackageMember { path: string; size: number; hash: string; content: Blob }
export interface VersionRef { assetId: string; n: number }
export interface Version {
  n: number; label: string; by: string; date: string; note: string; file?: string; fileContent?: Blob | string; packageMembers?: readonly CodePackageMember[]; archived?: boolean; meta?: Record<string, string>;
  /** Asset 版本属性（ISP-240/241）：YYYY-MM-DD，可空；同版替换保留原值 */
  generatedOn?: string; effectiveDate?: string;
  /** 上传时填写的来源说明（Source note） */
  sourceNote?: string;
  /** 上游准确来源版本（Source versions） */
  sourceVersions?: VersionRef[];
  /** 归档记录（ISP-249）：归档人与本地 ISO 时间 */
  archivedBy?: string; archivedAt?: string;
  /** 仅 Protocol / SAP：Document role 为 Amendment */
  amendment?: boolean;
}
export type Lifecycle = 'ACTIVE' | 'ARCHIVED' | 'DELETED';
export type Blinding = 'Unblinded' | 'Blinded';
export interface Study {
  id: string; name: string; ta: string; phase: string; admin: string; lifecycle: Lifecycle; blinding: Blinding;
  updated: string; desc: string; tenant: string; createdBy: string; createdAt: string;
}
export type MemberRole = 'DEV' | 'STAT' | 'DM' | 'QC' | 'VIEW';
export type BlindAttr = 'BLINDED' | 'UNBLINDED' | 'UNSET';
/** Study 成员。同一 Study 内同一 userId 只有一条记录；REMOVED 的再次加入时恢复这条 */
export interface StudyMember {
  id: string; studyId: string; userId: string; name: string; email: string;
  role: MemberRole; attr: BlindAttr;
  validFrom: string; validUntil: string | null;
  status: 'ACTIVE' | 'REMOVED'; isAdmin: boolean;
}
export interface Asset { id: string; studyId: string; name: string; code: string; tl: string; icon: string; source?: string; required?: boolean; versions: Version[] }
/** 指向某个 Asset 的某个版本（n 为内部序号） */
export interface BaselineSlot { assetId: string; n: number }
export type BaselineCode = 'PROTOCOL' | 'SAP';
/** Study Baseline：Protocol 与 SAP 的一组版本。DB.baselines 新的在前，每个 Study 的第一个是 Current */
export interface Baseline {
  id: string; studyId: string;
  label: string;
  slots: Partial<Record<BaselineCode, BaselineSlot>>;
  by: string; date: string; note: string;
}
export interface Protection { studyId: string; datasetId: string; versions: number[]; future: boolean }
export interface Dataset { id: string; studyId: string; space: 'dummy' | 'synthetic' | 'prod'; cat: string; name: string; label: string; versions: Version[] }

/** Dataset Package 模型（新）：一个 Package 固定 1 个 type + 1 个 mode，version 恒为 '1.0'，成员增删改走 auditLog，不新建 Package */
export type PackageType = 'RawData' | 'SDTM' | 'ADaM';
export type PackageMode = 'Dummy' | 'PROD';
export interface DatasetMember {
  id: string;
  datasetName: string;
  originalFileName: string;
  /** 只读，取自上传时的文件夹结构 */
  relativePath: string;
  cut?: string;
  /** YYYY-MM-DD，可空 */
  dataCutoffDate?: string;
  /** 指向某个已批准的 Asset 版本（Raw Data Spec / SDTM Spec / ADaM Spec） */
  specVersionId?: string;
  /** 仅 mode === 'PROD' 时有意义 */
  blindingProtection?: 'blinded' | 'unblinded';
  /** 上传的原件；种子数据没有原件 */
  content?: Blob;
}
export interface PackageAuditEntry {
  batchId: string;
  action: 'add-member' | 'replace-member' | 'remove-member' | 'create-package';
  actor: string;
  at: string;
  affectedCuts: string[];
  /** 本次上传的 Change note，选填 */
  note?: string;
}
export interface DatasetPackage {
  id: string;
  packageName: string;
  type: PackageType;
  mode: PackageMode;
  /** 版本号恒为 '1.0'：替换/新增成员是对同一个 Package 的登记更新，不产生新版本 */
  version: '1.0';
  studyId: string;
  members: DatasetMember[];
  auditLog: PackageAuditEntry[];
  /** 归档时间；有值即 Archived，内容保留、不可再维护和下载（ISP-167） */
  archivedAt?: string;
  /** 引用本包的 Event（目前仅演示数据，Event 侧选数尚未接 Package 模型） */
  eventIds?: string[];
}
export interface Ref { v: number; use: string }
export interface Workflow { id: string; loop: Loop; owner: string; created: string; updated: string; inputs: Record<string, string> }
export interface Produced { name: string; tl: string; icon: string; node?: NodeId; ver: number; src: string; used: string; date: string; promote: boolean }

export interface FlowUi { sel: NodeId | null; edge: string | null; inputsOpen: boolean; confirm: NodeId | null }
export interface Flow {
  ui: FlowUi;
  st: Rec<NodeStatus>;
  prog: Rec<number>;
  ver: Rec<number>;
  note: Partial<Record<NodeId, string>>;
  regen: Partial<Record<NodeId, boolean>>;
  wf: Record<Loop, string | null>;
  rev: { pend: Partial<Record<NodeId, boolean>> };
}
export interface EventRec {
  id: string; studyId: string; name: string; status: string; owner: string; goal: string; scope: string; reason: string;
  adopted: string; wfs: Workflow[]; updated: string; members: number;
  refs: { assets: Record<string, Ref>; datasets: Record<string, Ref> };
  produced: Produced[]; flow: Flow;
}
/** 审计 Action 取值固定（Action 筛选的选项来自实际出现过的记录） */
export type AuditAction =
  | 'Study created' | 'Study details updated'
  | 'Member added' | 'Member updated' | 'Blinding status changed' | 'Member removed'
  | 'Study Admin transferred' | 'Event Owner changed' | 'Version registered' | 'Version content replaced' | 'Version archived'
  | 'Study permissions updated' | 'Study deleted' | 'Study archived' | 'Study restored' | 'Blinding enabled' | 'Study unblinded';
export interface StudyDeletionEvidence {
  requestId: string;
  tenant: string;
  checkedRevision: string;
  result: 'Succeeded';
  verification: 'Demo';
}

/** 审计记录：time 为本地 ISO 串 YYYY-MM-DDTHH:mm；changes 一句话；reason 可空 */
export interface AuditEvent { id: string; studyId: string; time: string; actor: string; action: AuditAction; changes: string; reason: string | null; deletion?: StudyDeletionEvidence }
export interface Database {
  studyPolicies?: Record<string, Partial<Record<'document' | 'dataset', Record<string, string>>>>;
  me: { name: string; ini: string };
  seq: { study: number; event: number; asset: number; ds: number; baseline: number; member: number; audit: number };
  studies: Study[]; members: StudyMember[]; assets: Asset[]; baselines: Baseline[]; datasets: Dataset[]; protections: Protection[]; events: EventRec[];
  /** 新 Dataset Package 模型；与旧 datasets 数组并存，Event 侧引用暂未迁移 */
  datasetPackages: DatasetPackage[];
  /** 只增，新的在前 */
  audit: AuditEvent[];
  /** Simulated inputs for sources without a Demo service. */
  studyDeletionSignals?: Record<string, { activeOperations?: number; retentionHold?: boolean; unavailable?: boolean }>;
}

export interface NodeDef {
  id: NodeId; name: string; x: number; row: 1 | 2; w: number; inputs: NodeId[]; unit: string;
  wf: string; wfName: string; up: string; rep: boolean; file?: string;
}
export interface EdgeDef { id: string; to: NodeId; d: string; bx: number; by: number; pop: 'down' | 'up' }
