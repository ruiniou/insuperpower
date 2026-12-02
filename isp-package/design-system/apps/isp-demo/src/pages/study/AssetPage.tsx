import { assetVersionDependency } from '../../store/study';
import { useMemo, useState } from 'react';
import { Button, EmptyState, IconButton, Table, type TableColumn } from '@wiz/react';
import { ASSET_CATEGORIES, ASSET_CATEGORY_GROUPS, TYPE, type AssetCategory } from '../../store/assets';
import { canSeeAsset, canMaintainAsset } from '../../store/assetPermissions';
import { S } from '../../store/selectors';
import { go } from '../../router';
import { hrefStudy } from '../../store/actions';
import { canViewStudyPermissions } from '../../store/studyPermissions';
import { useDb } from '../../store/store';
import type { Asset, Version } from '../../store/types';
import { openDrawer, openModal, ui } from '../../store/ui';
import { dTime } from '../../store/dates';
import { CategoryContentHead, CategoryLayout, CategoryNav, PageToolbar, RowMenu, SearchBox } from './common';
import { AssetVersionDrawer, AssetVersionLabel } from './VersionDrawer';

const ICON: Record<string, string> = { doc: 'ri-file-text-line', list: 'ri-list-check', shell: 'ri-table-line', code: 'ri-code-line' };

interface AssetRow {
  asset: Asset;
  version: Version;
  cat: AssetCategory;
}

/** 行菜单只放作用于该版本的操作（PM Demo）；升版在版本抽屉 Version history 或分类 Upload File */
function versionActions({ asset, version }: AssetRow) {
  if (version.archived) return [];
  return ([
    { label: 'Update File', value: 'replace' },
    { label: 'Archive version', value: 'archive' },
  ] as const).map(({ label, value }) => {
    // Archive 被 Active Event 引用时仍可打开确认框，由确认框说明原因并只提供 Close（ISP-249 §3.2）
    const disabledReason = value === 'archive' ? undefined : assetVersionDependency(asset, version.n, value);
    return { label, value, disabled: Boolean(disabledReason), disabledReason };
  });
}

function openVersion({ asset, version }: AssetRow) {
  openDrawer({ kind: 'assetV', id: asset.id, n: version.n });
}

/**
 * Asset 页：左导航 3 组 12 固定分类（取代原 Type 筛选下拉），每类自己的版本表；
 * 顶部全局搜索跨所有分类按 File/Package name、Version 匹配，命中时整页切到「Search results」，按类上传入口随之隐藏；
 * 点任意分类清空搜索、回到该类正常列表。上传永远是按分类的入口，没有全局上传按钮。
 */
export function AssetPage({ sid }: { sid: string }) {
  useDb();
  const [catId, setCatId] = useState<string>(ASSET_CATEGORIES[0].id);
  const [query, setQuery] = useState('');
  const canManage = canViewStudyPermissions(sid);
  const assets = S.assetsOf(sid).filter(canSeeAsset);
  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  const activeCat = ASSET_CATEGORIES.find((c) => c.id === catId) ?? ASSET_CATEGORIES[0];

  const rowsOf = (cat: AssetCategory): AssetRow[] => assets
    .filter((asset) => cat.codes.includes(asset.code))
    .flatMap((asset) => asset.versions.map((version) => ({ asset, version, cat })));

  const matches = (row: AssetRow) => !needle || [row.asset.name, row.version.file, row.version.label]
    .some((value) => value?.toLowerCase().includes(needle));

  const rows = useMemo(() => (searching
    ? ASSET_CATEGORIES.flatMap((cat) => rowsOf(cat).filter(matches))
    : rowsOf(activeCat).filter(matches)
  ), [assets, searching, activeCat, needle]);

  const uploadCodes = (activeCat.uploadCodes ?? activeCat.codes).filter((code) => canMaintainAsset(sid, code));
  const upload = (code: string, assetId: string | null = null, replaceVersion?: number) =>
    openModal({ kind: 'uploadAsset', sid, assetId, code, replaceVersion });
  const uploadLabel = activeCat.kind === 'code' ? 'Upload Package' : 'Upload File';
  // 每个分类一个上传按钮（PM Demo）；Raw Data Spec 在表单内选 Document type，默认 RAW_SCHEMA，无权限时取第一个可上传类型
  const uploadButton = searching || uploadCodes.length === 0 ? null : (
    <Button variant="primary" leftIcon="ri-upload-2-line" onClick={() => upload(uploadCodes[0])}>{uploadLabel}</Button>
  );

  const columns: TableColumn[] = [
    { key: 'name', header: activeCat.kind === 'code' ? 'Package name' : 'File name', render: (_value, { asset, version }: AssetRow) => (
      <span className="app-nm">
        <i className={ICON[asset.icon] ?? ICON.doc} aria-hidden="true" />
        <span className="app-ell" title={version.file || asset.name}>{version.file || asset.name}</span>
      </span>
    ) },
    ...(!searching && activeCat.hasTypeColumn ? [{ key: 'type', header: 'Type', width: 160, render: (_value: unknown, { asset }: AssetRow) => TYPE(asset.code)?.name ?? asset.tl } as TableColumn] : []),
    ...(searching ? [{ key: 'cat', header: 'Category', width: 160, render: (_value: unknown, row: AssetRow) => <span className="cat-search-result__cat">{row.cat.label}</span> } as TableColumn] : []),
    { key: 'version', header: 'Version', width: 140, render: (_value, { version }: AssetRow) => <AssetVersionLabel version={version} /> },
    { key: 'by', header: 'Uploaded by', width: 140, render: (_value, { version }: AssetRow) => version.by },
    { key: 'uploaded', header: 'Uploaded at', width: 170, render: (_value, { version }: AssetRow) => dTime(version.date) },
    { key: 'status', header: 'Status', width: 100, render: (_value, { version }: AssetRow) => version.archived ? 'Archived' : 'Active' },
    { key: 'more', header: '', width: 56, align: 'right', render: (_value, row: AssetRow) => canMaintainAsset(sid, row.asset.code) && versionActions(row).length > 0 ? (
      <RowMenu
        label={`${row.asset.name} ${row.version.label}`}
        items={versionActions(row)}
        onSelect={(value) => {
          if (value === 'archive') openModal({ kind: 'archiveAssetVersion', sid, assetId: row.asset.id, n: row.version.n });
          else upload(row.asset.code, row.asset.id, value === 'replace' ? row.version.n : undefined);
        }}
      />
    ) : null },
  ];

  const activeRow = ({ asset, version }: AssetRow) =>
    ui.drawer?.kind === 'assetV' && ui.drawer.id === asset.id && ui.drawer.n === version.n;

  const selectCategory = (id: string) => { setQuery(''); setCatId(id); };

  const nav = <CategoryNav disabled={searching}
    items={ASSET_CATEGORIES.map((c) => ({ id: c.id, label: c.label, group: c.group, count: rowsOf(c).length }))}
    groups={ASSET_CATEGORY_GROUPS} value={catId} onSelect={selectCategory} />;

  return (
    <div className="studies">
      <PageToolbar
        search={<SearchBox value={query} onChange={setQuery} placeholder="Search file / package name or version" />}
        actions={canManage ? <IconButton icon="ri-shield-user-line" variant="outline" aria-label="Study Permissions"
          onClick={() => go(hrefStudy(sid, 'asset', 'permissions'))} /> : undefined}
      />
      <CategoryLayout nav={nav}>
        <CategoryContentHead title={searching ? 'Search results' : activeCat.label} actions={searching ? undefined : uploadButton} />
        <div className="page-scroll">
          {rows.length > 0 ? (
            <Table variant="plain" columnLayout="fixed" rowHeight={48} columns={columns} rows={rows}
              aria-label={searching ? 'Search results' : activeCat.label} onRowClick={openVersion} activeRow={activeRow} />
          ) : searching ? (
            <EmptyState title="No matching assets" description="Try a different search." />
          ) : (
            <EmptyState title={`No ${activeCat.label} yet`}
              description={uploadButton ? `Upload the first ${activeCat.kind === 'code' ? 'package' : 'file'} for this category.` : undefined}
              action={uploadButton || undefined} />
          )}
        </div>
      </CategoryLayout>
      {ui.drawer?.kind === 'assetV' && <AssetVersionDrawer key={ui.drawer.id} id={ui.drawer.id} n={ui.drawer.n} />}
    </div>
  );
}
