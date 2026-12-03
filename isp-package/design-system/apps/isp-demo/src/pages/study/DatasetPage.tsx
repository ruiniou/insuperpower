import { useMemo, useState } from 'react';
import { Button, Drawer, EmptyState, IconButton, Status, Table, Tabs, type TableColumn } from '@wiz/react';
import { go } from '../../router';
import { hrefStudy } from '../../store/actions';
import { DSP, memberRows, PKG_CATEGORIES, PKG_MODES } from '../../store/datasetPackages';
import { dTime } from '../../store/dates';
import { isWritable } from '../../store/role';
import { canViewStudyPermissions } from '../../store/studyPermissions';
import { useDb } from '../../store/store';
import type { DatasetMember, DatasetPackage, PackageMode, PackageType } from '../../store/types';
import { openDrawer, openModal, setDrawerWidth, ui } from '../../store/ui';
import { CategoryContentHead, CategoryLayout, CategoryNav, PageToolbar, RowMenu, SearchBox } from './common';

interface MemberRow { pkg: DatasetPackage; member: DatasetMember; }

const matches = (row: MemberRow, needle: string) => !needle || [row.pkg.packageName, row.member.datasetName, row.member.cut]
  .some((value) => value?.toLowerCase().includes(needle));

const HEADER_H = 48;

/**
 * Dataset 页（Package 模型）：左导航 3 固定分类（RawData / SDTM / ADaM），内有 Mode 页签（Dummy / Synthetic / PROD，带计数）；
 * 列表按 Member 展平，每行一个数据集成员。顶部全局搜索跨所有分类 + 所有 Mode，按 Package name / Dataset name / Cut 匹配。
 * 上传入口永远按分类（Upload Package），没有全局上传；Event 侧对 Dataset 的引用仍基于旧模型，见 handoff/18 号文档。
 */
export function DatasetPage({ sid }: { sid: string }) {
  useDb();
  const writable = isWritable(sid);
  const [type, setType] = useState<PackageType>('RawData');
  const [mode, setMode] = useState<PackageMode>('Dummy');
  const [query, setQuery] = useState('');
  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;

  const total = DSP.packagesOf(sid).length;
  const rowsOf = (t: PackageType, m: PackageMode): MemberRow[] => memberRows(sid, t, m);
  const rows = useMemo(() => (searching
    ? PKG_CATEGORIES.flatMap(({ key: t }) => PKG_MODES.flatMap((m) => rowsOf(t, m).filter((r) => matches(r, needle))))
    : rowsOf(type, mode).filter((r) => matches(r, needle))
  ), [sid, searching, type, mode, needle]);

  const upload = (pkgId: string | null = null) => openModal({ kind: 'uploadDatasetPackage', sid, type, mode, pkgId });
  const uploadButton = writable && !searching && (
    <Button variant="primary" leftIcon="ri-upload-2-line" onClick={() => upload(null)}>Upload Package</Button>
  );
  const permissions = canViewStudyPermissions(sid) && <IconButton icon="ri-shield-user-line" variant="outline"
    aria-label="Study Permissions" onClick={() => go(hrefStudy(sid, 'dataset', 'permissions:' + type))} />;

  const columns: TableColumn[] = [
    { key: 'pkg', header: 'Package name', render: (_v, { pkg }: MemberRow) => <span className="app-ell">{pkg.packageName}</span> },
    { key: 'ver', header: 'Version', width: 90, render: (_v, { pkg }: MemberRow) => pkg.version },
    { key: 'name', header: 'Dataset name', render: (_v, { member }: MemberRow) => <span className="app-mono app-ell">{member.datasetName}</span> },
    { key: 'cut', header: 'Cut', width: 110, render: (_v, { member }: MemberRow) => member.cut || '—' },
    { key: 'spec', header: 'Spec', width: 140, render: (_v, { member }: MemberRow) => member.specVersionId || '—' },
    { key: 'blind', header: 'Blinding protection', width: 160, render: (_v, { pkg, member }: MemberRow) => pkg.mode === 'PROD'
      ? (member.blindingProtection
        ? <Status variant="style1" tone={member.blindingProtection === 'blinded' ? 'purple' : 'grey'} textCase="normal">{member.blindingProtection === 'blinded' ? 'Blinded' : 'Unblinded'}</Status>
        : '—')
      : null },
    ...(searching ? [{ key: 'cat', header: 'Category', width: 150, render: (_v: unknown, { pkg }: MemberRow) => <span className="cat-search-result__cat">{pkg.type}, {pkg.mode}</span> } as TableColumn] : []),
    { key: 'more', header: '', width: 56, align: 'right', render: (_v, row: MemberRow) => writable ? (
      <RowMenu label={row.member.datasetName} items={[{ label: 'Open details', value: 'open' }, { label: 'Add / replace members', value: 'add' }]}
        onSelect={(v) => { if (v === 'open') openDrawer({ kind: 'dsPkgMember', pkgId: row.pkg.id, memberId: row.member.id }); if (v === 'add') upload(row.pkg.id); }} />
    ) : (
      <RowMenu label={row.member.datasetName} items={[{ label: 'Open details', value: 'open' }]}
        onSelect={(v) => { if (v === 'open') openDrawer({ kind: 'dsPkgMember', pkgId: row.pkg.id, memberId: row.member.id }); }} />
    ) },
  ];

  const nav = <CategoryNav disabled={searching}
    items={PKG_CATEGORIES.map((c) => ({ id: c.key, label: c.label, group: 'Dataset', count: PKG_MODES.reduce((sum, m) => sum + rowsOf(c.key, m).length, 0) }))}
    groups={['Dataset']} value={type} onSelect={(id) => setType(id as PackageType)} />;

  const modeTabs = !searching && (
    <Tabs variant="style-a" value={mode} onChange={(v) => setMode(v as PackageMode)}
      items={PKG_MODES.map((m) => ({ value: m, label: <>{m} <span className="app-lcn">{rowsOf(type, m).length}</span></> }))} />
  );

  return (
    <div className="studies">
      <PageToolbar
        search={<SearchBox value={query} onChange={setQuery} placeholder="Search package / dataset name or cut" />}
        actions={permissions || undefined} />
      <CategoryLayout nav={nav}>
        {/* 空状态自带上传 CTA 时隐藏标题行 CTA，避免一页两个同样的入口 */}
        <CategoryContentHead title={searching ? 'Search results' : PKG_CATEGORIES.find((c) => c.key === type)?.label ?? type}
          actions={!searching && rows.length > 0 ? uploadButton : undefined} />
        {modeTabs && <div className="cat-layout__tabs">{modeTabs}</div>}
        <div className="page-scroll">
          {rows.length > 0 ? (
            <Table variant="plain" columnLayout="fixed" rowHeight={48} columns={columns} rows={rows}
              aria-label={searching ? 'Search results' : `${type} ${mode} datasets`}
              onRowClick={(row: MemberRow) => openDrawer({ kind: 'dsPkgMember', pkgId: row.pkg.id, memberId: row.member.id })}
              activeRow={(row: MemberRow) => ui.drawer?.kind === 'dsPkgMember' && ui.drawer.pkgId === row.pkg.id && ui.drawer.memberId === row.member.id} />
          ) : searching ? (
            <EmptyState title="No matching datasets" description="Try a different search." />
          ) : (
            <EmptyState title={total === 0 ? 'No dataset packages yet' : `No ${mode} datasets in ${type} yet`}
              description={uploadButton ? 'Upload a package to add the first dataset members.' : undefined}
              action={uploadButton || undefined} />
          )}
        </div>
      </CategoryLayout>
      {ui.drawer?.kind === 'dsPkgMember' && <DatasetMemberDrawer pkgId={ui.drawer.pkgId} memberId={ui.drawer.memberId} />}
    </div>
  );
}

/** Member 详情抽屉：只读展示 + 版本恒为 1.0 的说明；审计条目按时间倒序列出 */
function DatasetMemberDrawer({ pkgId, memberId }: { pkgId: string; memberId: string }) {
  const found = DSP.member(pkgId, memberId);
  if (!found) return null;
  const { pkg, member } = found;
  return (
    <Drawer className="asset-dataset-drawer" title={member.datasetName} subtitle={`${pkg.packageName}, ${pkg.type} ${pkg.mode}`}
      top={HEADER_H} width={ui.drawerWidth} onWidthChange={setDrawerWidth} onClose={() => openDrawer(null)} aria-label="Dataset member">
      <div className="asset-drawer__details">
        <dl className="asset-drawer__metadata">
          <dt>Package</dt><dd>{pkg.packageName}</dd>
          <dt>Version</dt><dd>{pkg.version}</dd>
          <dt>Original file name</dt><dd>{member.originalFileName}</dd>
          <dt>Relative path</dt><dd>{member.relativePath}</dd>
          <dt>Cut</dt><dd>{member.cut || '—'}</dd>
          {member.dataCutoffDate && <><dt>Data cutoff date</dt><dd>{member.dataCutoffDate}</dd></>}
          <dt>Spec</dt><dd>{member.specVersionId || '—'}</dd>
          {pkg.mode === 'PROD' && <><dt>Blinding protection</dt><dd>{member.blindingProtection ?? 'Not set'}</dd></>}
        </dl>
        <section className="asset-drawer__section" aria-label="Audit log">
          <h3>Audit log</h3>
          {pkg.auditLog.length ? (
            <ul className="asset-drawer__items">
              {pkg.auditLog.map((entry) => (
                <li key={entry.batchId} className="asset-drawer__item">
                  <span>{entry.action}</span><span className="asset-drawer__muted">{entry.actor}, {dTime(entry.at)}</span>
                </li>
              ))}
            </ul>
          ) : <p className="asset-drawer__muted">No audit entries</p>}
        </section>
      </div>
    </Drawer>
  );
}
