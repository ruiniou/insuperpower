import type { Asset, Version } from './types';

/** Asset type catalog, including legacy types for existing records. */
export interface AssetType { code: string; name: string; cat: string; req: string[] }
export const TYPES: AssetType[] = [
  {"cat": "Design", "code": "PROTOCOL", "name": "Protocol / Amendment", "req": ["Protocol number", "External version / amendment no.", "Amendment type"]},
  {"cat": "Design", "code": "RAW_DATA_SPEC", "name": "Raw Data Spec", "req": []},
  {"cat": "Design", "code": "RAW_SCHEMA", "name": "Raw Data Spec", "req": []},
  {"cat": "Design", "code": "TFL_MOCKSHELL", "name": "Mock Shell", "req": []},
  {"cat": "Design", "code": "SAP", "name": "SAP", "req": ["SAP external version"]},
  {"cat": "Design", "code": "CRF", "name": "CRF / eCRF Export", "req": ["Capture system name", "Form version"]},
  {"cat": "Design", "code": "ACRF", "name": "aCRF", "req": ["Annotated CRF version", "Annotation revision"]},
  {"cat": "Design", "code": "TRANSFER_SPEC", "name": "External Data Transfer Spec", "req": ["Data provider", "Data source ID", "Contract version", "Transfer format"]},
  {"cat": "Design", "code": "ANALYSIS_DATA_SPEC", "name": "Independent ALS / SDS", "req": ["Actual content role", "External spec version"]},
  {"cat": "Design", "code": "SDTM_SPEC", "name": "SDTM Spec", "req": ["Spec version"]},
  {"cat": "Design", "code": "ADAM_SPEC", "name": "ADaM Spec", "req": ["Spec version"]},
  {"cat": "Design", "code": "TOC_TFL_DEFINITION", "name": "TOC / TFL Definition", "req": []},
  {"cat": "Design", "code": "TABLE_SHELL", "name": "Table Mock Shell", "req": ["Table object ID"]},
  {"cat": "Design", "code": "FIGURE_SHELL", "name": "Figure Mock Shell", "req": ["Figure object ID"]},
  {"cat": "Design", "code": "LISTING_SHELL", "name": "Listing Mock Shell", "req": ["Listing object ID"]},
  {"cat": "Design", "code": "ANALYSIS_DEFINITION_FILE", "name": "Independent Analysis Definition / ARM File", "req": []},
  {"cat": "Design", "code": "MAPPING_RULE_FILE", "name": "Independent Mapping / Derivation / Build Rules File", "req": ["Rule category"]},
  {"cat": "Design", "code": "DEFINE_XML", "name": "Define.xml", "req": []},
  {"cat": "Design", "code": "SDRG", "name": "SDRG", "req": []},
  {"cat": "Design", "code": "ADRG", "name": "ADRG", "req": []},
  {"cat": "Code & Scripts", "code": "SDTM_PROGRAM", "name": "SDTM Program", "req": ["Program language", "Program purpose"]},
  {"cat": "Code & Scripts", "code": "ADAM_PROGRAM", "name": "ADaM Program", "req": ["Program language", "Program purpose"]},
  {"cat": "Code & Scripts", "code": "TFL_PRODUCTION_CODE", "name": "TFL Production Code", "req": ["Program language"]},
  {"cat": "Code & Scripts", "code": "TFL_QC_CODE", "name": "TFL QC Code", "req": ["Program language", "QC purpose"]},
  {"cat": "Results & Deliverables", "code": "VALIDATION_REPORT", "name": "Validation Report", "req": ["Validation type", "Validated object version"]},
  {"cat": "Results & Deliverables", "code": "TFL_RESULT", "name": "TFL Result: Table / Figure / Listing", "req": ["Output subtype", "Business object ID"]},
  {"cat": "Results & Deliverables", "code": "QC_RESULT", "name": "QC Result", "req": ["QC result type", "Target version checked"]},
  {"cat": "Results & Deliverables", "code": "EVIDENCE_FILE", "name": "Independent Evidence File", "req": ["Evidence category"]},
  {"cat": "Results & Deliverables", "code": "EVIDENCE_PACKAGE", "name": "Evidence Package", "req": ["Evidence package purpose", "Fixed member list"]},
  {"cat": "Results & Deliverables", "code": "ANALYSIS_RESULT_PACKAGE", "name": "Analysis Result Package", "req": ["Analysis package purpose"]},
  {"cat": "Results & Deliverables", "code": "DELIVERY_PACKAGE", "name": "Delivery Package", "req": ["Delivery purpose"]},
  {"cat": "Results & Deliverables", "code": "CSR_OUTPUT_PACKAGE", "name": "CSR Output Package", "req": []},
  {"cat": "Results & Deliverables", "code": "SUBMISSION_PACKAGE", "name": "Submission Package", "req": []},
  {"cat": "Results & Deliverables", "code": "EXPORT_FILE", "name": "TOC / TFL Summary / Single TFL / Issue / Historical Export", "req": ["Export subtype", "Export source version", "Existing file format"]},
];
export const TYPE = (code: string): AssetType | undefined => {
  const name = CODE_TYPES[code];
  return name ? { code, name, cat: 'Code & Scripts', req: [] } : TYPES.find((t) => t.code === code);
};
export const FILE_UPLOAD_GROUPS = [
  { label: 'Study Design', codes: ['PROTOCOL', 'SAP'] },
  { label: 'Study Spec', codes: ['RAW_DATA_SPEC', 'RAW_SCHEMA', 'CRF', 'ACRF', 'ANALYSIS_DATA_SPEC', 'SDTM_SPEC', 'ADAM_SPEC', 'TFL_MOCKSHELL'] },
];
export const DS_CATS = ['RawData', 'SDTM', 'ADaM', 'Intermediate'] as const;
export const SCOPES: [string, string][] = [['EXPLORATORY', 'Exploratory'], ['INTERIM', 'Interim'], ['FORMAL', 'Formal'], ['SUPPLEMENTAL', 'Supplemental']];
export const FILE_OK = ['pdf', 'docx', 'rtf', 'txt', 'csv', 'xlsx', 'sas', 'r', 'py', 'json', 'xml'];
export const SHORT: Record<string, string> = { PROTOCOL: 'Protocol', SAP: 'SAP', CRF: 'CRF', ACRF: 'aCRF', ADAM_SPEC: 'ADaM Spec', SDTM_SPEC: 'SDTM Spec', TOC_TFL_DEFINITION: 'TOC', TABLE_SHELL: 'Shell', TFL_PRODUCTION_CODE: 'Prod. code' };
export const MODE_SPACE: Record<string, 'dummy' | 'synthetic' | 'prod'> = { Dummy: 'dummy', Synthetic: 'synthetic', PROD: 'prod' };

export const CODE_TYPES: Record<string, string> = {
  SDTM_PROGRAM: 'SDTM Code Package',
  ADAM_PROGRAM: 'ADaM Code Package',
  TFL_PRODUCTION_CODE: 'TFL Code Package',
  SDTM_QC_PROGRAM: 'SDTM Code Package (QC)',
  ADAM_QC_PROGRAM: 'ADaM Code Package (QC)',
  TFL_QC_CODE: 'TFL Code Package (QC)',
};

/**
 * Asset 左导航固定分类（Asset 页 IA 重构，2026-12）：3 组 12 类，取代原来的 Type 筛选下拉。
 * - codes：归入该分类的真实类型（用于分组、搜索匹配）
 * - uploadCodes：该分类「上传」入口里可选的真实类型；缺省等于 codes
 * - hasTypeColumn：是否在列表里额外显示 Type 列（仅 Raw Data Spec）
 * - kind：'file' 走单文件上传表单；'code' 走 Code Package（文件夹/ZIP）上传表单
 */
export interface AssetCategory {
  id: string; label: string; group: 'Study Design' | 'Study Spec' | 'Code';
  codes: string[]; uploadCodes?: string[]; hasTypeColumn?: boolean; kind: 'file' | 'code';
}
export const ASSET_CATEGORIES: AssetCategory[] = [
  { id: 'PROTOCOL', label: 'Protocol', group: 'Study Design', codes: ['PROTOCOL'], kind: 'file' },
  { id: 'SAP', label: 'SAP', group: 'Study Design', codes: ['SAP'], kind: 'file' },
  // Raw Data Spec 聚合历史上独立出现的几种真实类型；每行保留自己的真实类型，仅在本分类显示 Type 列
  { id: 'RAW_DATA_SPEC', label: 'Raw Data Spec', group: 'Study Spec',
    codes: ['RAW_DATA_SPEC', 'RAW_SCHEMA', 'CRF', 'ACRF', 'ANALYSIS_DATA_SPEC'],
    uploadCodes: ['RAW_SCHEMA', 'CRF', 'ACRF', 'ANALYSIS_DATA_SPEC'], hasTypeColumn: true, kind: 'file' },
  { id: 'SDTM_SPEC', label: 'SDTM Spec', group: 'Study Spec', codes: ['SDTM_SPEC'], kind: 'file' },
  { id: 'ADAM_SPEC', label: 'ADaM Spec', group: 'Study Spec', codes: ['ADAM_SPEC'], kind: 'file' },
  // Mock Shell 聚合 Table/Figure/Listing Shell（历史分类已如此）与遗留的 TOC 类型
  { id: 'MOCK_SHELL', label: 'Mock Shell', group: 'Study Spec',
    codes: ['TFL_MOCKSHELL', 'TABLE_SHELL', 'FIGURE_SHELL', 'LISTING_SHELL', 'TOC_TFL_DEFINITION'], uploadCodes: ['TFL_MOCKSHELL'], kind: 'file' },
  { id: 'SDTM_DEV', label: 'SDTM-DEV', group: 'Code', codes: ['SDTM_PROGRAM'], kind: 'code' },
  { id: 'SDTM_QC', label: 'SDTM-QC', group: 'Code', codes: ['SDTM_QC_PROGRAM'], kind: 'code' },
  { id: 'ADAM_DEV', label: 'ADaM-DEV', group: 'Code', codes: ['ADAM_PROGRAM'], kind: 'code' },
  { id: 'ADAM_QC', label: 'ADaM-QC', group: 'Code', codes: ['ADAM_QC_PROGRAM'], kind: 'code' },
  { id: 'TFL_DEV', label: 'TFL-DEV', group: 'Code', codes: ['TFL_PRODUCTION_CODE'], kind: 'code' },
  { id: 'TFL_QC', label: 'TFL-QC', group: 'Code', codes: ['TFL_QC_CODE'], kind: 'code' },
];
export const ASSET_CATEGORY_GROUPS: AssetCategory['group'][] = ['Study Design', 'Study Spec', 'Code'];
export const assetCategoryOf = (code: string): AssetCategory | undefined => ASSET_CATEGORIES.find((c) => c.codes.includes(code));

export function assetDirectoryType(asset: Asset) {
  const cat = assetCategoryOf(asset.code);
  if (cat) return { name: cat.label, group: cat.group };
  return { name: asset.tl, group: TYPE(asset.code)?.cat === 'Design' ? 'Study Spec' : 'Other' };
}

/** Protocol / SAP 带 Document role（Sub-version / Amendment），见 PM Demo documentRole 与 ISP-241 F06 */
export const DOCUMENT_ROLE_CODES = ['PROTOCOL', 'SAP'];
export const hasDocumentRole = (code: string) => DOCUMENT_ROLE_CODES.includes(code);

/** 来源归一：Mock Shell 历史类型 → TFL_MOCKSHELL，旧 Raw Data Spec → RAW_SCHEMA，QC 代码包 → 对应 DEV 类型 */
const SOURCE_KEY: Record<string, string> = {
  TABLE_SHELL: 'TFL_MOCKSHELL', FIGURE_SHELL: 'TFL_MOCKSHELL', LISTING_SHELL: 'TFL_MOCKSHELL', TOC_TFL_DEFINITION: 'TFL_MOCKSHELL',
  RAW_DATA_SPEC: 'RAW_SCHEMA',
  SDTM_QC_PROGRAM: 'SDTM_PROGRAM', ADAM_QC_PROGRAM: 'ADAM_PROGRAM', TFL_QC_CODE: 'TFL_PRODUCTION_CODE',
};
export const sourceKey = (code: string) => SOURCE_KEY[code] ?? code;

/** Source versions 候选类型（PM Demo v3.3 上传表单来源映射）；未列出的类型（Protocol、SAP、CRF、aCRF、ALS/SDS）不提供 Source versions */
export const SOURCE_TYPES: Record<string, string[]> = {
  RAW_SCHEMA: ['CRF', 'ACRF', 'ANALYSIS_DATA_SPEC'],
  SDTM_SPEC: ['RAW_SCHEMA'],
  ADAM_SPEC: ['SDTM_SPEC', 'SAP', 'TFL_MOCKSHELL'],
  TFL_MOCKSHELL: ['SAP', 'RAW_SCHEMA'],
  SDTM_PROGRAM: ['SDTM_SPEC', 'RAW_SCHEMA', 'SDTM_PROGRAM'],
  ADAM_PROGRAM: ['ADAM_SPEC', 'ADAM_PROGRAM'],
  TFL_PRODUCTION_CODE: ['TFL_MOCKSHELL', 'ADAM_SPEC', 'SDTM_SPEC', 'TFL_PRODUCTION_CODE'],
};
export const sourceTypesFor = (code: string): string[] => SOURCE_TYPES[sourceKey(code)] ?? [];

/** 详情 Artifact Type：实际类型名（PM Demo Jn）。Mock Shell 历史类型统一显示 Mock Shell */
export function artifactTypeName(code: string): string {
  if (code === 'PROTOCOL') return 'Protocol';
  if (assetCategoryOf(code)?.id === 'MOCK_SHELL') return 'Mock Shell';
  return TYPE(code)?.name ?? code;
}

/** 详情 Origin（PM Demo）：上传时填写的 Source note；未填时外部上传显示 External upload，其他来源显示 Asset 级来源 */
export function versionOrigin(asset: Asset, version: Version): string {
  if (version.sourceNote) return version.sourceNote;
  if (!asset.source || asset.source === 'Uploaded') return 'External upload';
  return asset.source;
}

/** 代码包轨道（PM Demo Code track） */
export const codeTrackOf = (code: string): 'DEV' | 'QC' | undefined =>
  CODE_TYPES[code] ? (CODE_TYPES[code].endsWith('(QC)') ? 'QC' : 'DEV') : undefined;

/** 上传表单 Artifact Type（PM Demo 取分类类型名）：文件分类用分类名，代码包用实际类型名 */
export function uploadArtifactTypeName(code: string): string {
  if (CODE_TYPES[code]) return CODE_TYPES[code];
  return assetCategoryOf(code)?.label ?? artifactTypeName(code);
}

/**
 * Artifact to version 候选的类型匹配（PM Demo）：Raw Data Spec 下按实际类型匹配，
 * RAW_SCHEMA 同时匹配旧 RAW_DATA_SPEC；其他分类同分类即可。
 */
export function sameVersioningType(assetCode: string, formCode: string): boolean {
  const cat = assetCategoryOf(formCode);
  if (!cat || !cat.codes.includes(assetCode)) return false;
  if (cat.id !== 'RAW_DATA_SPEC') return true;
  return sourceKey(assetCode) === sourceKey(formCode);
}
