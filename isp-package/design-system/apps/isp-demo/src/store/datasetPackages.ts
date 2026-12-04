import { nowIso } from '@wiz/isp';
import { emit, getDb } from './store';
import type { DatasetMember, DatasetPackage, PackageAuditEntry, PackageMode, PackageType } from './types';
import { ME_USER } from './people';

/** Dataset 左导航 3 固定分类，与 PackageType 一一对应 */
export const PKG_CATEGORIES: { key: PackageType; label: string }[] = [
  { key: 'RawData', label: 'Raw Data' },
  { key: 'SDTM', label: 'SDTM' },
  { key: 'ADaM', label: 'ADaM' },
];
export const PKG_MODES: PackageMode[] = ['Dummy', 'PROD'];

export const DSP = {
  packagesOf: (sid: string, type?: PackageType, mode?: PackageMode) =>
    getDb().datasetPackages.filter((p) => p.studyId === sid && (!type || p.type === type) && (!mode || p.mode === mode)),
  package: (id: string): DatasetPackage | undefined => getDb().datasetPackages.find((p) => p.id === id),
};

/** 包内 Cut 去重拼接；没有可显示的值时为 Not provided（ISP-163 F03） */
export const cutsLabel = (cuts: (string | undefined)[]) => [...new Set(cuts.filter(Boolean))].join(', ') || 'Not provided';

/** 当前分类内查询：包名、相对路径、Cut、版本的连续片段（ISP-163 F04） */
export function matchesPackage(pkg: DatasetPackage, query: string) {
  const needle = query.trim().toLowerCase();
  return !needle || [pkg.packageName, `version ${pkg.version}`, `v${pkg.version}`, ...pkg.members.flatMap((m) => [m.relativePath, m.cut ?? ''])]
    .some((value) => value.toLowerCase().includes(needle));
}

const nextId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

export interface NewMemberInput {
  datasetName: string; originalFileName: string; relativePath: string;
  cut?: string; dataCutoffDate?: string; specVersionId?: string; blindingProtection?: 'blinded' | 'unblinded'; content?: Blob;
}

function audit(action: PackageAuditEntry['action'], affectedCuts: string[], note?: string): PackageAuditEntry {
  return { batchId: nextId('BATCH'), action, actor: getDb().me.name || ME_USER.name, at: nowIso(), affectedCuts, note: note?.trim() || undefined };
}

/** 当前登记 = 时间最新的一条审计（详情里的 Uploaded by / Uploaded at / Change note 取它） */
export const latestRegistration = (pkg: DatasetPackage): PackageAuditEntry | undefined =>
  pkg.auditLog.reduce<PackageAuditEntry | undefined>((last, e) => (!last || e.at > last.at ? e : last), undefined);

/** 新建 Package（一次上传创建一个 Package + 若干 Member），仅本分类、本 Mode 可见 */
export function createDatasetPackage(input: { sid: string; packageName: string; type: PackageType; mode: PackageMode; members: NewMemberInput[]; note?: string }): DatasetPackage {
  const members: DatasetMember[] = input.members.map((m) => ({ id: nextId('MBR'), ...m }));
  const pkg: DatasetPackage = {
    id: nextId('PKG'), packageName: input.packageName, type: input.type, mode: input.mode, version: '1.0',
    studyId: input.sid, members, auditLog: [audit('create-package', members.map((m) => m.cut).filter((c): c is string => !!c), input.note)],
  };
  getDb().datasetPackages.push(pkg);
  return pkg;
}

/** 已有 Package 追加 / 替换成员：不产生新 Package，只登记审计 */
export function addMembersToPackage(pkgId: string, inputs: NewMemberInput[], note?: string): DatasetPackage | undefined {
  const pkg = DSP.package(pkgId);
  if (!pkg || pkg.archivedAt) return undefined;
  const members = inputs.map((m) => ({ id: nextId('MBR'), ...m }));
  pkg.members.push(...members);
  pkg.auditLog.unshift(audit('add-member', members.map((m) => m.cut).filter((c): c is string => !!c), note));
  return pkg;
}

/** 删除包内数据集：至少保留一个（ISP-165）；历史登记保留 */
export function deleteMembers(pkgId: string, ids: string[]): void {
  const pkg = DSP.package(pkgId);
  if (!pkg || pkg.archivedAt) return;
  const removed = pkg.members.filter((m) => ids.includes(m.id));
  if (!removed.length || removed.length === pkg.members.length) return;
  pkg.members = pkg.members.filter((m) => !ids.includes(m.id));
  pkg.auditLog.unshift(audit('remove-member', removed.map((m) => m.cut).filter((c): c is string => !!c), 'Deleted selected datasets'));
  emit();
}

export function archivePackage(pkgId: string): void {
  const pkg = DSP.package(pkgId);
  if (!pkg || pkg.archivedAt) return;
  pkg.archivedAt = nowIso();
  emit();
}

/** ZIP 内单个数据集的路径：按 Cut 分目录 */
export const zipPathOf = (m: DatasetMember) => `data-cuts/${encodeURIComponent(m.cut || 'Not provided')}/${m.relativePath.replace(/^\.\//, '')}`;

async function zipPackages(packages: { pkg: DatasetPackage; members: DatasetMember[]; folder: string }[], manifest: (files: { path: string; dataCut?: string }[][]) => unknown): Promise<Blob> {
  const { BlobReader, BlobWriter, TextReader, ZipWriter } = await import('@zip.js/zip.js');
  const writer = new ZipWriter(new BlobWriter('application/zip'), { useWebWorkers: false });
  const listed: { path: string; dataCut?: string }[][] = [];
  const taken = new Set<string>();
  for (const { members, folder } of packages) {
    const files: { path: string; dataCut?: string }[] = [];
    for (const m of members) {
      let path = folder + zipPathOf(m);
      if (taken.has(path)) path = `${folder}${m.id}/${zipPathOf(m)}`;
      taken.add(path);
      await writer.add(path, m.content ? new BlobReader(m.content) : new TextReader('Fictional demonstration file'));
      files.push({ path, dataCut: m.cut });
    }
    listed.push(files);
  }
  await writer.add('dataset-manifest.json', new TextReader(JSON.stringify(manifest(listed), null, 2)));
  return writer.close();
}

/** 打包下载单个数据包并附清单；种子数据没有原件，写入演示占位内容 */
export const buildDatasetZip = (pkg: DatasetPackage, members: DatasetMember[]) =>
  zipPackages([{ pkg, members, folder: '' }], ([files]) => ({ packageId: pkg.id, version: pkg.version, files }));

/** 当前分类批量下载：每个数据包一个目录，同名包以 ID 区分（ISP-167 F03） */
export const buildCategoryZip = (packages: DatasetPackage[]) =>
  zipPackages(packages.map((pkg) => ({ pkg, members: pkg.members, folder: `${encodeURIComponent(pkg.packageName)}_${pkg.id}/` })),
    (files) => ({ packages: packages.map((pkg, i) => ({ packageId: pkg.id, packageName: pkg.packageName, version: pkg.version, files: files[i] })) }));
