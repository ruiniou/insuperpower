import { useState } from 'react';
import { Button, Drawer, DrawerSectionHead, Tooltip } from '@wiz/react';
import { VersionRow } from '@wiz/isp';
import { go } from '../../router';
import { hrefEvent } from '../../store/actions';
import { assetDownloadFile, assetDownloadPackage } from '../../store/assetDownload';
import { canDownloadAsset, canMaintainAsset, canPreviewAsset, canSeeAsset } from '../../store/assetPermissions';
import { toast } from '../../store/store';
import { artifactTypeName, hasDocumentRole, versionOrigin } from '../../store/assets';
import { cutOf, specOf, SPACE, S } from '../../store/selectors';
import type { Version } from '../../store/types';
import { openModal, setDrawerWidth, ui, openDrawer } from '../../store/ui';
import { dDate, dTime } from '../../store/dates';
import { LifecycleMark } from './common';
import './asset-version-drawer.css';

const HEADER_H = 48;

export function AssetVersionLabel({ version, inButton = false }: { version: Version; inButton?: boolean }) {
  return (
    <span className="app-inline">
      {version.label}
      {version.archived && <LifecycleMark v="ARCHIVED" focusable={!inButton} tooltip={!inButton} />}
    </span>
  );
}

export function AssetVersionDrawer({ id, n }: { id: string; n?: number }) {
  const [preparingZip, setPreparingZip] = useState(false);
  const asset = S.asset(id);
  const version = asset && (n == null ? S.latest(asset) : S.vOf(asset, n));
  const [preview, setPreview] = useState<{ version: Version; name: string; text: string } | null>(null);
  if (!asset || !version || !canSeeAsset(asset)) return null;

  const previewFiles = canPreviewAsset(asset) ? (version.packageMembers
    ?.filter(({ path }) => /\.(sas|r|py|txt|csv|json|xml)$/i.test(path))
    .map(({ path, content }) => ({ name: path, content }))
    ?? (version.file && version.fileContent && (typeof version.fileContent === 'string' || /^text\//.test(version.fileContent.type))
      ? [{ name: version.file, content: version.fileContent }] : [])) : [];

  const openPreview = async (file: typeof previewFiles[number]) => {
    try {
      const text = typeof file.content === 'string' ? file.content : await file.content.text();
      const current = S.asset(id);
      if (current && canPreviewAsset(current) && S.vOf(current, version.n) === version) {
        setPreview({ version, name: file.name, text });
      }
    } catch {
      toast('Could not open the preview. Try again.', { type: 'error' });
    }
  };

  const events = S.assetUsers(asset, version.n);
  const fileFormat = version.file ? version.file.split('.').pop()?.toUpperCase() : undefined;
  const fileSize = version.file && version.fileContent != null
    ? (typeof version.fileContent === 'string' ? new Blob([version.fileContent]).size : version.fileContent.size) : undefined;
  // 只展示仍可读的准确来源版本（ISP-245 R06）
  const sourceRows = (version.sourceVersions ?? []).flatMap((ref) => {
    const source = S.asset(ref.assetId);
    const entry = source && S.vOf(source, ref.n);
    return source && entry && canSeeAsset(source) ? [{ source, entry }] : [];
  });
  const selectVersion = (value: number) => openDrawer({ kind: 'assetV', id, n: value });

  const download = async () => {
    if (preparingZip) return;
    let file;
    if (version.packageMembers) {
      setPreparingZip(true);
      try {
        file = await assetDownloadPackage(id, version.n);
      } finally {
        setPreparingZip(false);
      }
    } else {
      file = assetDownloadFile(id, version.n);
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
  };

  return (
    <Drawer className="asset-dataset-drawer" title={asset.name} top={HEADER_H}
      width={ui.drawerWidth} onWidthChange={setDrawerWidth} onClose={() => openDrawer(null)}
      aria-label="Asset version">
      <div className="asset-drawer__details">
        <dl className="asset-drawer__metadata">
          <dt>Artifact Type</dt><dd>{artifactTypeName(asset.code)}</dd>
          <dt>Version</dt><dd><AssetVersionLabel version={version} /></dd>
          <dt>Status</dt><dd>{version.archived ? 'Archived' : 'Active'}</dd>
          {version.archived && version.archivedAt && <><dt>Archived</dt><dd>{dTime(version.archivedAt)} by {version.archivedBy}</dd></>}
          <dt>Generated on</dt><dd>{dDate(version.generatedOn) || '—'}</dd>
          <dt>Effective date</dt><dd>{dDate(version.effectiveDate ?? version.meta?.['Effective date']) || '—'}</dd>
          {version.file && <>
            <dt>File</dt>
            <dd className="asset-drawer__file">
              <span className="app-ell">{version.file}</span>
              <span className="asset-drawer__file-actions">
                {previewFiles[0] && <Button size="small" onClick={() => void openPreview(previewFiles[0])}>Preview</Button>}
                {!version.archived && version.fileContent && canDownloadAsset(asset) && (
                  <Button size="small" variant="primary" leftIcon="ri-download-2-line" onClick={download}>Download</Button>
                )}
              </span>
            </dd>
          </>}
          {fileFormat && <><dt>Format</dt><dd>{fileFormat}</dd></>}
          {fileSize != null && <><dt>Size</dt><dd>{fileSize.toLocaleString()} bytes</dd></>}
          {hasDocumentRole(asset.code) && <><dt>Document role</dt><dd>{version.amendment ? 'Amendment' : 'Sub-version'}</dd></>}
          {version.packageMembers && <>
            <dt>Files</dt>
            <dd className="asset-drawer__file">
              <span>{version.packageMembers.length}</span>
              <span className="asset-drawer__file-actions">
                {!version.archived && canDownloadAsset(asset) && <Button size="small" variant="primary" leftIcon="ri-download-2-line"
                  disabled={preparingZip} onClick={download}>
                  {preparingZip ? 'Preparing ZIP…' : 'Download ZIP'}
                </Button>}
              </span>
            </dd>
            <dt>Size</dt><dd>{version.packageMembers.reduce((total, member) => total + member.size, 0).toLocaleString()} bytes</dd></>}
          <dt>Uploaded</dt><dd>{dTime(version.date)} by {version.by}</dd>
          <dt>Origin</dt><dd>{versionOrigin(asset, version)}</dd>
        </dl>

        {version.packageMembers && previewFiles.length > 0 && <section className="asset-drawer__section" aria-label="Preview files">
          <h3>Preview files</h3>
          <ul className="asset-drawer__items">{previewFiles.map((file) => <li key={file.name}>
            <Button variant="link" onClick={() => void openPreview(file)}>{file.name}</Button>
          </li>)}</ul>
        </section>}
        {preview?.version === version && canPreviewAsset(asset) && <section className="asset-drawer__section" aria-label="File preview">
          <h3>{preview.name}</h3>
          <pre className="study-permissions__preview">{preview.text}</pre>
        </section>}

        {sourceRows.length > 0 && <section className="asset-drawer__section" aria-labelledby="asset-source-versions">
          <h3 id="asset-source-versions">Source versions</h3>
          <ul className="asset-drawer__items">
            {sourceRows.map(({ source, entry }) => (
              <li key={source.id + ':' + entry.n}>
                <button type="button" className="asset-drawer__item" onClick={() => openDrawer({ kind: 'assetV', id: source.id, n: entry.n })}>
                  <span>{source.name} {entry.label}</span><span className="asset-drawer__muted">{artifactTypeName(source.code)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>}

        <section className="asset-drawer__section" aria-labelledby="asset-referenced-events">
          <h3 id="asset-referenced-events">Referenced Events</h3>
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

        {/* 升版入口放在 Artifact 级的版本历史区（与 Dataset 抽屉一致）；行菜单只放版本级操作 */}
        <section className="asset-drawer__section" aria-label="Version history">
          <DrawerSectionHead title="Version history" count={asset.versions.length}
            actions={canMaintainAsset(asset.studyId, asset.code) && asset.versions.some((entry) => !entry.archived) ? (
              <Button leftIcon="ri-upload-2-line" onClick={() => openModal({ kind: 'uploadAsset', sid: asset.studyId, assetId: asset.id, code: asset.code })}>Upload new version</Button>
            ) : undefined} />
            <ul className="asset-drawer__items">
              {asset.versions.map((entry) => {
                const description = <span className="asset-drawer__muted">{dTime(entry.date)} by {entry.by}</span>;
                const isViewing = entry.n === version.n;
                const selectButton = (
                  <button type="button" className="asset-drawer__item" onClick={() => selectVersion(entry.n)}>
                    <AssetVersionLabel version={entry} inButton />
                    {description}
                  </button>
                );
                return (
                  <li key={entry.n}>
                    {isViewing ? (
                      <div className="asset-drawer__item" aria-current="true">
                        <span><AssetVersionLabel version={entry} /> <span className="asset-drawer__muted">(Viewing)</span></span>
                        {description}
                      </div>
                    ) : entry.archived ? (
                      <Tooltip content="Archived" direction="top" className="asset-drawer__version-tooltip">
                        {selectButton}
                      </Tooltip>
                    ) : selectButton}
                  </li>
                );
              })}
            </ul>
        </section>
      </div>
    </Drawer>
  );
}

/** 数据集版本抽屉：标题只放名称，副标题「Type, Mode」；label 表格里已有，抽屉不重复；版本行右侧显示 Cut，Spec 单独一行 */
export function DatasetVersionDrawer({ id }: { id: string }) {
  const d = S.ds(id);
  if (!d) return null;
  const lv = S.latest(d), users = S.dsUsers(d);
  return (
    <Drawer className="asset-dataset-drawer" title={d.name} subtitle={`${d.cat}, ${SPACE(d.space)!.name}`} top={HEADER_H} width={ui.drawerWidth} onWidthChange={setDrawerWidth} onClose={() => openDrawer(null)} aria-label="Version history">
      <div className="dataset-drawer__versions">
        <DrawerSectionHead title="Versions" count={d.versions.length}
        actions={<Button leftIcon="ri-upload-2-line" onClick={() => openModal({ kind: 'uploadDataset', sid: d.studyId, dsId: d.id, mode: SPACE(d.space)!.mode })}>Upload new version</Button>} />
      {d.versions.map((v, i) => {
        const us = users.filter((e) => e.refs.datasets[d.id].v === v.n);
        return <VersionRow key={v.n} label={v.label} latest={i === 0} by={v.by} date={v.date} note={v.note} cut={cutOf(v)} spec={specOf(v)} hideUnused usedBy={us.map((e) => e.name)} behind={v.n < lv.n} />;
      })}
      </div>
    </Drawer>
  );
}
