import { nowIso } from '@wiz/isp';
import { getDb } from './store';
import type { DatasetMember, DatasetPackage, PackageAuditEntry, PackageMode, PackageType } from './types';
import { ME_USER } from './people';

/** Dataset 左导航 3 固定分类，与 PackageType 一一对应 */
export const PKG_CATEGORIES: { key: PackageType; label: string }[] = [
  { key: 'RawData', label: 'Raw Data' },
  { key: 'SDTM', label: 'SDTM' },
  { key: 'ADaM', label: 'ADaM' },
];
export const PKG_MODES: PackageMode[] = ['Dummy', 'Synthetic', 'PROD'];

export const DSP = {
  packagesOf: (sid: string, type?: PackageType, mode?: PackageMode) =>
    getDb().datasetPackages.filter((p) => p.studyId === sid && (!type || p.type === type) && (!mode || p.mode === mode)),
  package: (id: string): DatasetPackage | undefined => getDb().datasetPackages.find((p) => p.id === id),
  member: (pkgId: string, memberId: string): { pkg: DatasetPackage; member: DatasetMember } | undefined => {
    const pkg = DSP.package(pkgId);
    const member = pkg?.members.find((m) => m.id === memberId);
    return pkg && member ? { pkg, member } : undefined;
  },
};

/** 按分类展平成行（每个 Member 一行），Dataset 页表格直接用 */
export function memberRows(sid: string, type: PackageType, mode: PackageMode) {
  return DSP.packagesOf(sid, type, mode).flatMap((pkg) => pkg.members.map((member) => ({ pkg, member })));
}

const nextId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

export interface NewMemberInput {
  datasetName: string; originalFileName: string; relativePath: string;
  cut?: string; dataCutoffDate?: string; specVersionId?: string; blindingProtection?: 'blinded' | 'unblinded';
}

function audit(action: PackageAuditEntry['action'], affectedCuts: string[]): PackageAuditEntry {
  return { batchId: nextId('BATCH'), action, actor: getDb().me.name || ME_USER.name, at: nowIso(), affectedCuts };
}

/** 新建 Package（一次上传创建一个 Package + 若干 Member），仅本分类、本 Mode 可见 */
export function createDatasetPackage(input: { sid: string; packageName: string; type: PackageType; mode: PackageMode; members: NewMemberInput[] }): DatasetPackage {
  const members: DatasetMember[] = input.members.map((m) => ({ id: nextId('MBR'), ...m }));
  const pkg: DatasetPackage = {
    id: nextId('PKG'), packageName: input.packageName, type: input.type, mode: input.mode, version: '1.0',
    studyId: input.sid, members, auditLog: [audit('create-package', members.map((m) => m.cut).filter((c): c is string => !!c))],
  };
  getDb().datasetPackages.push(pkg);
  return pkg;
}

/** 已有 Package 追加 / 替换成员：不产生新 Package，只登记审计 */
export function addMembersToPackage(pkgId: string, inputs: NewMemberInput[]): DatasetPackage | undefined {
  const pkg = DSP.package(pkgId);
  if (!pkg) return undefined;
  const members = inputs.map((m) => ({ id: nextId('MBR'), ...m }));
  pkg.members.push(...members);
  pkg.auditLog.unshift(audit('add-member', members.map((m) => m.cut).filter((c): c is string => !!c)));
  return pkg;
}
