import { useEffect, useState } from 'react';
import { Button, ConfirmDialog, EmptyState, IconButton, PopoverMenu, Status, Table, type TableColumn } from '@wiz/react';
import { go } from '../../router';
import { hrefStudy } from '../../store/actions';
import { buildCategoryZip, cutsLabel, DSP, latestRegistration, matchesPackage, PKG_CATEGORIES, PKG_MODES, zipPathOf } from '../../store/datasetPackages';
import { dTime } from '../../store/dates';
import { isWritable } from '../../store/role';
import { canViewStudyPermissions } from '../../store/studyPermissions';
import { useDb } from '../../store/store';
import type { DatasetPackage, PackageMode, PackageType } from '../../store/types';
import { openDrawer, openModal, ui } from '../../store/ui';
import { CategoryContentHead, CategoryLayout, CategoryNav, PageToolbar, SearchBox } from './common';
import { DatasetPackageDrawer } from './DatasetPackageDrawer';
import { saveZip } from './saveZip';
import { AssetVersionDrawer } from './VersionDrawer';

const MODE_GROUP: Record<PackageMode, string> = { Dummy: 'Dummy Data', PROD: 'PROD Data' };
const categoryLabel = (type: PackageType) => PKG_CATEGORIES.find((c) => c.key === type)?.label ?? type;

/**
 * Dataset 页：左导航按 Dummy Data / PROD Data 分组，各 RawData / SDTM / ADaM；一个 Package 一行（ISP-163）。
 * 搜索只在当前分类内，切换分类即清空。Event 侧对 Dataset 的引用仍基于旧模型，见 handoff/18 号文档。
 */
export function DatasetPage({ sid }: { sid: string }) {
  useDb();
  const writable = isWritable(sid);
  const [{ type, mode }, setCategory] = useState<{ type: PackageType; mode: PackageMode }>({ type: 'RawData', mode: 'PROD' });
  const [query, setQuery] = useState('');
  const [downloading, setDownloading] = useState<'Download All' | 'Download Latest' | null>(null);
  // 上传后打开的数据包可能属于其他分类，左导航跟随到该分类
  const openPkgId = ui.drawer?.kind === 'dsPkg' ? ui.drawer.pkgId : null;
  useEffect(() => {
    const pkg = openPkgId ? DSP.package(openPkgId) : undefined;
    if (pkg) setCategory({ type: pkg.type, mode: pkg.mode });
  }, [openPkgId]);

  const total = DSP.packagesOf(sid).length;
  // 不做 memo：store 是原地修改，依赖数组感知不到上传后的新数据
  const packages = DSP.packagesOf(sid, type, mode);
  const rows = packages.filter((pkg) => matchesPackage(pkg, query));
  const title = `${categoryLabel(type)}, ${mode}`;
  // 批量下载范围：当前类型 + 模式下未归档的包，不受搜索影响；本期两个入口取同一份当前登记（ISP-167 F03）
  const downloadable = packages.filter((pkg) => !pkg.archivedAt);
  const downloadFiles = downloadable.flatMap((pkg) => pkg.members.map((m) => ({
    id: m.id, pkg: pkg.packageName, path: zipPathOf(m).replace(/^data-cuts\/[^/]+\//, ''), version: pkg.version, cut: m.cut || 'Not provided',
  })));
  const noDownload = downloadable.length ? undefined : `No active packages in ${title}.`;

  const upload = () => openModal({ kind: 'uploadDatasetPackage', sid, type, mode, pkgId: null });
  const uploadButton = writable && (
    <Button variant="primary" leftIcon="ri-upload-2-line" onClick={() => upload()}>Upload Package</Button>
  );
  const permissions = canViewStudyPermissions(sid) && <IconButton icon="ri-shield-user-line" variant="outline"
    aria-label="Study Permissions" onClick={() => go(hrefStudy(sid, 'dataset', 'permissions:' + type))} />;

  const columns: TableColumn[] = [
    { key: 'pkg', header: 'Package name', width: 200, render: (_v, pkg: DatasetPackage) => <span className="app-ell">{pkg.packageName}</span> },
    { key: 'ver', header: 'Version', width: 80, render: (_v, pkg: DatasetPackage) => pkg.version },
    { key: 'cut', header: 'Cut', width: 120, render: (_v, pkg: DatasetPackage) => <span className="app-ell">{cutsLabel(pkg.members.map((m) => m.cut))}</span> },
    { key: 'by', header: 'Uploaded by', width: 130, render: (_v, pkg: DatasetPackage) => <span className="app-ell">{latestRegistration(pkg)?.actor ?? 'Not provided'}</span> },
    { key: 'at', header: 'Uploaded at', width: 170, render: (_v, pkg: DatasetPackage) => { const at = latestRegistration(pkg)?.at; return at ? dTime(at) : 'Not provided'; } },
    { key: 'status', header: 'Status', width: 90, render: (_v, pkg: DatasetPackage) => <Status variant="style1" tone="grey" textCase="normal">{pkg.archivedAt ? 'Archived' : 'Active'}</Status> },
  ];

  const nav = <CategoryNav
    items={PKG_MODES.flatMap((m) => PKG_CATEGORIES.map((c) => ({ id: `${m}/${c.key}`, label: c.label, group: MODE_GROUP[m], count: DSP.packagesOf(sid, c.key, m).length })))}
    groups={PKG_MODES.map((m) => MODE_GROUP[m])} value={`${mode}/${type}`}
    onSelect={(id) => { const [m, t] = id.split('/') as [PackageMode, PackageType]; setCategory({ type: t, mode: m }); setQuery(''); openDrawer(null); }} />;

  return (
    <div className="studies">
      <PageToolbar
        search={<SearchBox value={query} onChange={setQuery} placeholder="Package name, version, path or Cut" />}
        actions={<>
          {permissions}
          <PopoverMenu align="right" width={180}
            trigger={<IconButton icon="ri-more-2-fill" variant="outline" aria-label="Study Dataset actions" tooltip="More" />}
            items={['Download All', 'Download Latest'].map((label) => ({ label, value: label, disabled: !!noDownload, disabledReason: noDownload }))}
            onSelect={(value) => setDownloading(value as 'Download All' | 'Download Latest')} />
        </>} />
      <CategoryLayout nav={nav}>
        <CategoryContentHead title={title} actions={uploadButton || undefined} />
        <div className="page-scroll">
          {rows.length > 0 ? (
            <Table variant="plain" columnLayout="fixed" rowHeight={48} columns={columns} rows={rows} aria-label={`${type} ${mode} datasets`}
              onRowClick={(pkg: DatasetPackage) => openDrawer({ kind: 'dsPkg', pkgId: pkg.id })}
              activeRow={(pkg: DatasetPackage) => ui.drawer?.kind === 'dsPkg' && ui.drawer.pkgId === pkg.id} />
          ) : packages.length > 0 ? (
            <EmptyState title="No matching datasets" description="Try a different search." />
          ) : (
            <EmptyState title={total === 0 ? 'No dataset packages yet' : `No ${mode} datasets in ${type} yet`}
              description={uploadButton ? 'Upload a package to add the first dataset members.' : undefined}
              action={uploadButton || undefined} />
          )}
        </div>
      </CategoryLayout>
      {downloading && <ConfirmDialog title={downloading} width={640} confirmLabel="Download ZIP" cancelLabel="Cancel"
        description={`${title}: current versions of all active packages.`}
        onCancel={() => setDownloading(null)}
        onConfirm={() => { void saveZip(() => buildCategoryZip(downloadable), `${type}-${mode}-datasets.zip`); setDownloading(null); }}>
        <Table variant="plain" columnLayout="fixed" className="ds-download" aria-label="Files to download" rows={downloadFiles}
          columns={[
            { key: 'pkg', header: 'Package name', width: 180, render: (v: string) => <span className="app-ell" title={v}>{v}</span> },
            { key: 'path', header: 'Path', render: (v: string) => <span className="app-ell" title={v}>{v}</span> },
            { key: 'version', header: 'Version', width: 72 },
            { key: 'cut', header: 'Cut', width: 88 },
          ]} />
      </ConfirmDialog>}
      {ui.drawer?.kind === 'assetV' && <AssetVersionDrawer key={ui.drawer.id} id={ui.drawer.id} n={ui.drawer.n} />}
      {ui.drawer?.kind === 'dsPkg' && <DatasetPackageDrawer key={ui.drawer.pkgId} pkgId={ui.drawer.pkgId} writable={writable} />}
    </div>
  );
}
