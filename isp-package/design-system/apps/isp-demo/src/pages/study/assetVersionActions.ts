import type { PopoverMenuItem } from '@wiz/react';
import { assetDownloadFile, assetDownloadPackage } from '../../store/assetDownload';
import { canDownloadAsset, canMaintainAsset, canPreviewAsset } from '../../store/assetPermissions';
import { codeTrackOf } from '../../store/assets';
import { toast } from '../../store/store';
import { assetVersionDependency } from '../../store/study';
import type { Asset, Version } from '../../store/types';
import { openDrawer, openModal } from '../../store/ui';

/**
 * 单个版本的操作：列表行菜单与详情抽屉 More 菜单共用同一份清单，项目、顺序、禁用规则一致。
 * 按使用频率 / 重要性排序：下载 → 预览 → 升版 → 同版替换 → 归档。
 */

export const isCodePackage = (asset: Asset) => Boolean(codeTrackOf(asset.code));

/** 可预览的文本内容：代码包取可读成员，单文件取文本原件；无 P 时为空 */
export function previewFilesOf(asset: Asset, version: Version): { name: string; content: Blob | string }[] {
  if (!canPreviewAsset(asset)) return [];
  if (version.packageMembers) {
    return version.packageMembers
      .filter(({ path }) => /\.(sas|r|py|txt|csv|json|xml)$/i.test(path))
      .map(({ path, content }) => ({ name: path, content }));
  }
  return version.file && version.fileContent && (typeof version.fileContent === 'string' || /^text\//.test(version.fileContent.type))
    ? [{ name: version.file, content: version.fileContent }] : [];
}

export function assetVersionMenuItems(asset: Asset, version: Version, preparingZip = false): PopoverMenuItem[] {
  const isPackage = isCodePackage(asset);
  const canMaintain = canMaintainAsset(asset.studyId, asset.code);
  const replaceBlocked = assetVersionDependency(asset, version.n, 'replace');
  return [
    ...(!version.archived && canDownloadAsset(asset) ? [isPackage
      ? { label: preparingZip ? 'Preparing ZIP…' : 'Download ZIP', value: 'download', disabled: preparingZip }
      : { label: 'Download', value: 'download' }] : []),
    ...(!isPackage && previewFilesOf(asset, version).length ? [{ label: 'Preview', value: 'preview' }] : []),
    ...(canMaintain && asset.versions.some((entry) => !entry.archived)
      ? [{ label: 'Upload new version', value: 'upload' }] : []),
    ...(canMaintain && !version.archived ? [
      { label: 'Update File', value: 'replace', disabled: Boolean(replaceBlocked), disabledReason: replaceBlocked || undefined },
      { label: 'Archive version', value: 'archive' },
    ] : []),
  ];
}

/** 演示：仅对有原件的版本真正下载，其余只展示入口 */
export async function downloadAssetVersion(asset: Asset, version: Version, setPreparing?: (value: boolean) => void) {
  if (!version.packageMembers && !version.fileContent) return;
  let file;
  if (isCodePackage(asset)) {
    if (!version.packageMembers) return;
    setPreparing?.(true);
    try {
      file = await assetDownloadPackage(asset.id, version.n);
    } finally {
      setPreparing?.(false);
    }
  } else {
    file = assetDownloadFile(asset.id, version.n);
  }
  if ('error' in file) { toast(file.error, { type: 'error' }); return; }
  const url = URL.createObjectURL(file.content);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** 执行菜单项；preview / download 由调用方覆盖（抽屉内就地预览、显示 Preparing ZIP） */
export function runAssetVersionAction(asset: Asset, version: Version, value: string, own: { preview?: () => void; download?: () => void } = {}) {
  const sid = asset.studyId;
  if (value === 'download') (own.download ?? (() => void downloadAssetVersion(asset, version)))();
  else if (value === 'preview') (own.preview ?? (() => openDrawer({ kind: 'assetV', id: asset.id, n: version.n, preview: true })))();
  else if (value === 'upload') openModal({ kind: 'uploadAsset', sid, assetId: asset.id, code: asset.code });
  else if (value === 'replace') openModal({ kind: 'uploadAsset', sid, assetId: asset.id, code: asset.code, replaceVersion: version.n });
  else if (value === 'archive') openModal({ kind: 'archiveAssetVersion', sid, assetId: asset.id, n: version.n });
}
