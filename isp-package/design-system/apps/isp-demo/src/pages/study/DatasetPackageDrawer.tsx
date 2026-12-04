import { useState } from 'react';
import { Button, ConfirmDialog, Drawer, IconButton, PopoverMenu, Status, Table, Tabs, type TableColumn } from '@wiz/react';
import { archivePackage, buildDatasetZip, cutsLabel, deleteMembers, DSP, latestRegistration } from '../../store/datasetPackages';
import { go } from '../../router';
import { hrefEvent } from '../../store/actions';
import { canSeeAsset } from '../../store/assetPermissions';
import { dTime } from '../../store/dates';
import { S } from '../../store/selectors';
import { toast } from '../../store/store';
import type { DatasetMember, DatasetPackage, PackageAuditEntry } from '../../store/types';
import { openDrawer, openModal, setDsDrawerWidth, ui } from '../../store/ui';
import './asset-version-drawer.css';

const HEADER_H = 48;

async function download(pkg: DatasetPackage, members: DatasetMember[], name: string) {
  try {
    const url = URL.createObjectURL(await buildDatasetZip(pkg, members));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
    toast('Could not prepare this ZIP. Try downloading it again.', { type: 'error' });
  }
}

/** Spec 指向 Asset 的准确版本（`资产id:版本号`）：可读时给链接，指向的版本不可读时为 Unavailable（ISP-166） */
function SpecField({ id }: { id?: string }) {
  const [assetId, n] = (id ?? '').split(':');
  const asset = S.asset(assetId);
  const version = asset && S.vOf(asset, Number(n));
  return asset && version && canSeeAsset(asset)
    ? <Button variant="link" onClick={() => openDrawer({ kind: 'assetV', id: asset.id, n: version.n })}>{asset.name} {version.label}</Button>
    : <small className="asset-drawer__muted">{id ? 'Spec unavailable' : 'Spec not linked'}</small>;
}

/** Package 详情抽屉：Details / History 两个页签；整包下载与归档在标题行（ISP-165 / 167 / 168） */
export function DatasetPackageDrawer({ pkgId, writable }: { pkgId: string; writable: boolean }) {
  const [tab, setTab] = useState('details');
  const [selected, setSelected] = useState<string[]>([]);
  /** 待删除的数据集 id（批量或单行发起） */
  const [removing, setRemoving] = useState<string[] | null>(null);
  const [archiving, setArchiving] = useState(false);
  const pkg = DSP.package(pkgId);
  if (!pkg) return null;
  const current = latestRegistration(pkg);
  const archived = Boolean(pkg.archivedAt);
  const canEdit = writable && !archived;
  const chosen = pkg.members.filter((m) => selected.includes(m.id));
  const doomed = pkg.members.filter((m) => removing?.includes(m.id));
  const deletesAll = doomed.length === pkg.members.length;
  const prod = pkg.mode === 'PROD';
  const events = (pkg.eventIds ?? []).flatMap((id) => S.event(id) ?? []);
  // 字段名只在表头出现一次；各数据包列结构一致，Dummy 的盲态保护显示 Not applicable
  const memberColumns: TableColumn[] = [
    { key: 'name', header: 'Dataset', render: (_v, m: DatasetMember) => (
      <span className="ds-member">
        <span className="app-ell" title={m.relativePath.replace(/^\.\//, '')}>{m.datasetName}</span>
        <SpecField id={m.specVersionId} />
      </span>
    ) },
    { key: 'cut', header: 'Data Cut', width: 96, render: (_v, m: DatasetMember) => (
      <span className="ds-member">
        <span className="app-ell">{m.cut || 'Not provided'}</span>
        {m.dataCutoffDate && <small className="asset-drawer__muted" title="Data cutoff date">{m.dataCutoffDate}</small>}
      </span>
    ) },
    { key: 'blind', header: 'Blinding protection', width: 144, render: (_v, m: DatasetMember) => !prod
      ? <span className="asset-drawer__muted">Not applicable</span>
      : <Status variant="style1" tone={m.blindingProtection === 'blinded' ? 'purple' : 'grey'} textCase="normal">
          {m.blindingProtection === 'blinded' ? 'Protected' : m.blindingProtection === 'unblinded' ? 'Not protected' : 'Not set'}
        </Status> },
  ];

  // 列与顺序同 Demo；抽屉放不下时横向滚动
  const historyColumns: TableColumn[] = [
    { key: 'cut', header: 'Data Cut', width: 96, render: (_v, e: PackageAuditEntry) => <span className="ds-history__wrap">{cutsLabel(e.affectedCuts)}</span> },
    { key: 'op', header: 'Operation', width: 152, render: (_v, e: PackageAuditEntry) => (e.action === 'remove-member' ? 'Deleted datasets' : 'Uploaded datasets') },
    { key: 'by', header: 'Uploaded by', width: 128, render: (_v, e: PackageAuditEntry) => <span className="app-ell" title={e.actor}>{e.actor}</span> },
    { key: 'at', header: 'Uploaded at', width: 168, render: (_v, e: PackageAuditEntry) => dTime(e.at) },
    { key: 'note', header: 'Change note', width: 240, render: (_v, e: PackageAuditEntry) => <span className="ds-history__wrap">{e.note || 'Not provided'}</span> },
  ];

  return (
    <Drawer className="asset-dataset-drawer" title={<span className="ds-drawer__title">
        <span className="app-ell">{pkg.packageName}</span>
        <small className="asset-drawer__muted app-ell">{pkg.mode} Data, {pkg.type}{archived ? ', Archived' : ''}</small>
      </span>}
      top={HEADER_H} width={ui.dsDrawerWidth} onWidthChange={setDsDrawerWidth} onClose={() => openDrawer(null)} aria-label="Dataset package"
      actions={archived ? undefined : <>
        <IconButton icon="ri-download-2-line" size="compact" aria-label="Download" tooltip="Download"
          onClick={() => void download(pkg, pkg.members, 'dataset-package.zip')} />
        {writable && <PopoverMenu align="right" width={200} items={[{ label: 'Archive version', value: 'archive' }]} onSelect={() => setArchiving(true)}
          trigger={<IconButton icon="ri-more-2-fill" size="compact" aria-label="More actions" tooltip="More" />} />}
      </>}>
      <div className="ds-drawer__tabs">
        <Tabs variant="style-b" value={tab} onChange={setTab} aria-label="Package views"
          items={[{ value: 'details', label: 'Details' }, { value: 'history', label: 'History' }]} />
      </div>
      <div className="ds-drawer__body">
        {tab === 'history' ? (
          <div className="ds-members-scroll">
            <Table variant="plain" columnLayout="fixed" rowHeight={48} className="ds-members ds-history" aria-label="History"
              columns={historyColumns} rows={pkg.auditLog} />
          </div>
        ) : <>
          <dl className="asset-drawer__metadata">
            <dt>Package ID</dt><dd className="app-mono">{pkg.id}</dd>
            <dt>Version</dt><dd>{pkg.version}</dd>
            <dt>Data mode</dt><dd>{pkg.mode}</dd>
            <dt>Data Cut</dt><dd>{cutsLabel(pkg.members.map((m) => m.cut))}</dd>
            <dt>Uploaded by</dt><dd>{current?.actor ?? 'Not provided'}</dd>
            <dt>Uploaded at</dt><dd>{current ? dTime(current.at) : 'Not provided'}</dd>
            <dt>Change note</dt><dd>{current?.note ?? 'Not provided'}</dd>
          </dl>
          <section className="asset-drawer__section" aria-label="Datasets">
            <div className="ds-section-head">
              <h3>Datasets <span className="asset-drawer__muted">{chosen.length ? `${chosen.length} of ${pkg.members.length} selected` : pkg.members.length}</span></h3>
              {chosen.length > 0 ? <div className="app-inline">
                <IconButton icon="ri-download-2-line" size="compact" aria-label="Download selected datasets" tooltip="Download"
                  onClick={() => void download(pkg, chosen, 'selected-datasets.zip')} />
                {canEdit && <IconButton icon="ri-delete-bin-line" size="compact" aria-label="Delete selected" tooltip="Delete"
                  onClick={() => setRemoving(chosen.map((m) => m.id))} />}
              </div> : canEdit && <Button variant="link" leftIcon="ri-add-line" onClick={() => openModal({ kind: 'uploadDatasetPackage', sid: pkg.studyId, type: pkg.type, mode: pkg.mode, pkgId: pkg.id })}>Add dataset</Button>}
            </div>
            <div className="ds-members-scroll">
            <Table variant="plain" columnLayout="fixed" rowHeight={56} className="ds-members" selectable={!archived} columns={memberColumns} rows={pkg.members} aria-label="Datasets"
              selectedRows={pkg.members.flatMap((m, i) => selected.includes(m.id) ? [i] : [])}
              onSelectionChange={(rows) => setSelected(rows.map((i) => pkg.members[i].id))} />
            </div>
          </section>
          <section className="asset-drawer__section" aria-label="Referenced Events">
            <h3>Referenced Events</h3>
            {events.length ? (
              <ul className="asset-drawer__items">
                {events.map((event) => (
                  <li key={event.id}>
                    <button type="button" className="asset-drawer__item" onClick={() => go(hrefEvent(event.id, 'overview'))}>
                      <span>{event.name}</span><span className="asset-drawer__muted">{event.id}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="asset-drawer__muted">No referenced events</p>}
          </section>
        </>}
      </div>
      {removing && <ConfirmDialog title="Delete selected datasets" confirmLabel="Delete" showConfirm={!deletesAll}
        cancelLabel={deletesAll ? 'Close' : 'Cancel'}
        description={deletesAll ? 'At least one dataset must remain in the package.' : 'Delete the selected datasets from Version 1.0? Earlier upload records and existing Event inputs are retained.'}
        onConfirm={() => { deleteMembers(pkg.id, removing); setSelected((ids) => ids.filter((id) => !removing.includes(id))); setRemoving(null); }}
        onCancel={() => setRemoving(null)}>
        <ul className="asset-drawer__items">{doomed.map((m) => <li key={m.id}>{m.datasetName}, {m.cut || 'Not provided'}</li>)}</ul>
      </ConfirmDialog>}
      {archiving && <ConfirmDialog title="Archive dataset version" confirmLabel="Archive version" cancelLabel="Cancel"
        description="This version will stay in history and become unavailable for future Event selection."
        onConfirm={() => { archivePackage(pkg.id); setSelected([]); setArchiving(false); }} onCancel={() => setArchiving(false)}>
        <dl className="asset-drawer__metadata"><dt>Package</dt><dd>{pkg.packageName}</dd><dt>Version</dt><dd>{pkg.version}</dd></dl>
      </ConfirmDialog>}
    </Drawer>
  );
}
