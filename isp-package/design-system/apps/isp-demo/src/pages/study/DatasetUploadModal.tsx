import { useRef, useState } from 'react';
import { Button, Field, FileChip, IconButton, Input, Message, Modal, PopoverMenu, Select, Table, Upload, type TableColumn } from '@wiz/react';
import { ValidityPicker } from '@wiz/isp';
import { canSeeAsset } from '../../store/assetPermissions';
import { checkDatasetFiles, DATASET_LIMIT_TEXT, fromDrop, fromFiles, fromZip, type PickedFile } from '../../store/datasetFiles';
import { addMembersToPackage, createDatasetPackage, DSP, PKG_CATEGORIES, PKG_MODES } from '../../store/datasetPackages';
import { S } from '../../store/selectors';
import { useDb } from '../../store/store';
import type { PackageMode, PackageType } from '../../store/types';
import { closeModal, openDrawer } from '../../store/ui';
import './asset-version-drawer.css';
import './dataset-upload.css';

const NEW = '__new';
const NO_SPEC = '__none';
// Raw Data 包括 Raw Data Spec 分类下的全部规范（ISP-166 F01）
const SPEC_FIELD: Record<PackageType, { label: string; codes: string[] }> = {
  RawData: { label: 'Raw Data Spec', codes: ['RAW_DATA_SPEC', 'RAW_SCHEMA', 'CRF', 'ACRF', 'ANALYSIS_DATA_SPEC'] },
  SDTM: { label: 'SDTM Spec', codes: ['SDTM_SPEC'] },
  ADaM: { label: 'ADaM Spec', codes: ['ADAM_SPEC'] },
};

interface Draft extends PickedFile { id: number; name: string; cut: string; date: string; spec: string; protection: '' | 'blinded' | 'unblinded' }

const PROTECTION = [{ value: 'unblinded', label: 'Not protected' }, { value: 'blinded', label: 'Protected' }];
const dateValue = (date: string) => ({ start: date ? date + 'T00:00' : '', end: null });

const relative = (path: string) => './' + path;
const conflictKey = (cut: string | undefined, path: string) => `${cut?.trim() ?? ''}\n${path.toLowerCase()}`;

/**
 * pkgId 为空：Upload Package，可新建或选已有 Package，支持多文件、文件夹、ZIP（ISP-164）。
 * pkgId 非空：Add dataset，向当前 Package 添加一个文件。
 */
export function DatasetUploadModal({ sid, type: type0, mode: mode0, pkgId }: { sid: string; type: PackageType; mode: PackageMode; pkgId: string | null }) {
  useDb();
  const single = pkgId !== null;
  const [target, setTarget] = useState(pkgId ?? NEW);
  const pkg = target === NEW ? undefined : DSP.package(target);
  const [packageName, setPackageName] = useState('');
  const [newMode, setNewMode] = useState<PackageMode>(mode0);
  const [newType, setNewType] = useState<PackageType>(type0);
  const mode = pkg?.mode ?? newMode;
  const type = pkg?.type ?? newType;
  const [note, setNote] = useState('');
  const [batchCut, setBatchCut] = useState('');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const nextId = useRef(0);
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement | null>(null);
  const zipInput = useRef<HTMLInputElement>(null);

  const spec = SPEC_FIELD[type];
  const specOptions = [{ value: NO_SPEC, label: 'Not linked' }, ...S.assetsOf(sid)
    .filter((a) => spec.codes.includes(a.code) && canSeeAsset(a))
    .flatMap((a) => a.versions.filter((v) => !v.archived).map((v) => ({ value: `${a.id}:${v.n}`, label: `${a.name} ${v.label}` })))];

  const add = async (load: () => PickedFile[] | Promise<PickedFile[]>) => {
    if (reading) return;
    setReading(true);
    setFileError('');
    try {
      const picked = await load();
      checkDatasetFiles([...drafts, ...picked].map((f) => ({ path: f.path, size: f.content.size })));
      setDrafts((current) => [...current, ...picked.map((f) => ({
        ...f, id: ++nextId.current, name: f.content.name.replace(/\.[^.]+$/, ''), cut: '', date: '', spec: '', protection: '' as const,
      }))]);
    } catch (error) {
      setFileError(error instanceof Error ? error.message : 'Could not read the selected files.');
    } finally {
      setReading(false);
    }
  };
  const pick = (input: HTMLInputElement, load: (files: File[]) => PickedFile[] | Promise<PickedFile[]>) => {
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length) void add(() => load(files));
  };
  const update = (id: number, patch: Partial<Draft>) => setDrafts((list) => list.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const clearSpecs = () => setDrafts((list) => list.map((d) => ({ ...d, spec: '' })));
  const remove = (id: number) => setDrafts((list) => list.filter((d) => d.id !== id));

  // 同一 Cut 下相对路径不能重复（含包内已登记的数据集）
  const taken = new Set((pkg?.members ?? []).map((m) => conflictKey(m.cut, m.relativePath)));
  const conflicts = new Set<number>();
  for (const d of drafts) {
    const key = conflictKey(d.cut, relative(d.path));
    if (taken.has(key)) conflicts.add(d.id);
    taken.add(key);
  }
  const nameError = submitted && !pkg && !packageName.trim() ? 'Enter a package name.' : '';
  const missingProtection = (d: Draft) => mode === 'PROD' && !d.protection;
  const invalid = (!pkg && !packageName.trim()) || conflicts.size > 0 || drafts.some((d) => !d.name.trim() || missingProtection(d));

  const submit = () => {
    setSubmitted(true);
    if (invalid || !drafts.length) return;
    const members = drafts.map((d) => ({
      datasetName: d.name.trim(), originalFileName: d.content.name, relativePath: relative(d.path), content: d.content,
      cut: d.cut.trim() || undefined, dataCutoffDate: d.date || undefined, specVersionId: d.spec || undefined,
      blindingProtection: mode === 'PROD' && d.protection ? d.protection : undefined,
    }));
    const saved = pkg ? addMembersToPackage(pkg.id, members, note)
      : createDatasetPackage({ sid, packageName: packageName.trim(), type, mode, members, note });
    if (!saved) { setFileError('This package can no longer be changed.'); return; }
    closeModal();
    openDrawer({ kind: 'dsPkg', pkgId: saved.id });
  };

  const unprotected = drafts.filter(missingProtection).length;

  const columns: TableColumn[] = [
    { key: 'name', header: 'Dataset', render: (_v, d: Draft) => (
      <span className="ds-upload__cell">
        <Input size="small" aria-label={`Dataset name, ${d.path}`} title={d.path} value={d.name}
          error={conflicts.has(d.id) ? 'Same path and Cut already added' : submitted && !d.name.trim() ? 'Required' : ''}
          onChange={(e) => update(d.id, { name: e.target.value })} />
        {/* 只有来自文件夹或 ZIP 的文件需要所在目录来区分同名文件 */}
        {d.path.includes('/') && <small className="asset-drawer__muted app-ell" title={d.path}>{d.path.slice(0, d.path.lastIndexOf('/') + 1)}</small>}
      </span>
    ) },
    { key: 'cut', header: 'Cut', width: 104, render: (_v, d: Draft) => (
      <Input size="small" aria-label={`Cut, ${d.path}`} maxLength={64} value={d.cut} onChange={(e) => update(d.id, { cut: e.target.value })} />
    ) },
    { key: 'date', header: 'Cutoff date', width: 152, render: (_v, d: Draft) => (
      <ValidityPicker dateOnly clearable size="small" aria-label={`Data cutoff date, ${d.path}`} placeholder="Optional"
        value={dateValue(d.date)} onChange={({ start }) => update(d.id, { date: start.slice(0, 10) })} />
    ) },
    { key: 'spec', header: spec.label, width: 184, render: (_v, d: Draft) => (
      <Select size="small" aria-label={`${spec.label}, ${d.path}`} value={d.spec || NO_SPEC} options={specOptions}
        onChange={(value) => update(d.id, { spec: value === NO_SPEC ? '' : value })} />
    ) },
    ...(mode === 'PROD' ? [{ key: 'protection', header: 'Protection', width: 164, render: (_v: unknown, d: Draft) => (
      <Select size="small" aria-label={`Blinding protection, ${d.path}`} placeholder="Select" options={PROTECTION} value={d.protection || undefined}
        error={submitted && missingProtection(d) ? 'Required' : ''} onChange={(value) => update(d.id, { protection: value as Draft['protection'] })} />
    ) }] : []),
    { key: 'remove', header: '', width: 56, render: (_v, d: Draft) => (
      <IconButton icon="ri-delete-bin-line" size="small" aria-label={`Remove ${d.path}`} tooltip="Remove" onClick={() => remove(d.id)} />
    ) },
  ];

  const fileTable = (
    <section className="ds-upload__files" aria-label="Files to upload"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => { e.preventDefault(); void add(() => fromDrop(e.dataTransfer)); }}>
      <Field label="Files" required error={fileError}>
        {/* 批量只有 Cut：写入当前全部待上传文件（ISP-164 F04） */}
        <div className="ds-upload__toolbar">
          <Input size="small" aria-label="Cut for all files" placeholder="Cut for all files" maxLength={64} value={batchCut} onChange={(e) => setBatchCut(e.target.value)} />
          <Button size="small" onClick={() => setDrafts((list) => list.map((d) => ({ ...d, cut: batchCut })))}>Apply</Button>
          <PopoverMenu className="ds-upload__more" align="right" width={160}
            items={[{ label: 'Add files', value: 'files' }, { label: 'Choose folder', value: 'folder' }, { label: 'Upload ZIP', value: 'zip' }]}
            onSelect={(value) => ({ files: filesInput, folder: folderInput, zip: zipInput })[value as 'files' | 'folder' | 'zip'].current?.click()}
            trigger={<Button variant="link" leftIcon="ri-add-line" disabled={reading}>{reading ? 'Reading files…' : 'Add more'}</Button>} />
        </div>
      </Field>
      <Table className="ds-upload__table" variant="plain" columnLayout="fixed" rowHeight={56} aria-label="Files" columns={columns} rows={drafts} />
      {unprotected > 0 && <small className="asset-drawer__muted" role="status">{unprotected} {unprotected === 1 ? 'file still needs' : 'files still need'} protection</small>}
    </section>
  );

  const title = single ? 'Add dataset' : 'Upload Package';

  return (
    <Modal title={title} width={!single && drafts.length ? 1000 : 640} onClose={closeModal}
      footer={<>
        <Button onClick={closeModal}>Cancel</Button>
        <Button variant="primary" disabled={reading || !drafts.length} onClick={submit}>{single ? 'Add dataset' : 'Upload'}</Button>
      </>}>
      <div className="app-form">
        {submitted && invalid && <Message tone="error">Check the highlighted fields.</Message>}
        {!single && <Select label="Package" aria-label="Package" value={target}
          onChange={(value) => { setTarget(value); clearSpecs(); }}
          options={[{ value: NEW, label: 'New package' }, ...DSP.packagesOf(sid).filter((p) => !p.archivedAt)
            .map((p) => ({ value: p.id, label: `${p.packageName} (${p.mode} ${p.type}, ${p.id})` }))]} />}
        {single ? (
          // Add dataset：数据包属性只作展示，不做成表单控件
          <dl className="asset-drawer__metadata">
            <dt>Package</dt><dd>{pkg?.packageName}</dd>
            <dt>Version</dt><dd>1.0</dd>
            <dt>Data mode</dt><dd>{mode}</dd>
            <dt>Dataset type</dt><dd>{type}</dd>
          </dl>
        ) : <>
          <div className="app-form__row2">
            <Input label="Package name" required={!pkg} disabled={!!pkg} value={pkg?.packageName ?? packageName} error={nameError} onChange={(e) => setPackageName(e.target.value)} />
            <Input label="Version" readOnly value="1.0" />
          </div>
          {/* 已有包沿用其模式和类型：控件保持下拉，置灰 */}
          <div className="app-form__row2">
            <Select label="Data mode" aria-label="Data mode" required disabled={!!pkg} value={mode} options={PKG_MODES} onChange={(value) => setNewMode(value as PackageMode)} />
            <Select label="Dataset type" aria-label="Dataset type" required disabled={!!pkg} value={type} options={PKG_CATEGORIES.map((c) => c.key)}
              onChange={(value) => { setNewType(value as PackageType); clearSpecs(); }} />
          </div>
        </>}
        <Input label="Change note" maxLength={1000} placeholder="Optional" value={note} onChange={(e) => setNote(e.target.value)} />

        {!single && <>
          <input ref={filesInput} type="file" hidden multiple data-testid="ds-files-input" onChange={(e) => pick(e.target, fromFiles)} />
          <input ref={(el) => { folderInput.current = el; el?.setAttribute('webkitdirectory', ''); }} type="file" hidden multiple
            onChange={(e) => pick(e.target, fromFiles)} />
          <input ref={zipInput} type="file" hidden accept=".zip" onChange={(e) => pick(e.target, ([file]) => fromZip(file))} />
        </>}
        {drafts.length === 0 && <Field label={single ? 'File' : 'Files'} required error={fileError}>
          {single ? (
            <Upload className="study-upload__zone" multiple={false} showFiles={false} files={[]} disabled={reading} invalid={!!fileError}
              title="Drop a file or browse" hint="One file, up to 5 MB."
              onFilesPick={(files) => void add(() => fromFiles(files))} />
          ) : (
            <Upload className="study-upload__zone" showFiles={false} disabled={reading} invalid={!!fileError}
              title={reading ? 'Reading files…' : 'Drop files, a folder or a ZIP'} hint={DATASET_LIMIT_TEXT}
              onFilesDrop={(data) => void add(() => fromDrop(data))}
              browseActions={<>
                <Button size="small" disabled={reading} onClick={() => filesInput.current?.click()}>Add files</Button>
                <Button size="small" disabled={reading} onClick={() => folderInput.current?.click()}>Choose folder</Button>
                <Button size="small" disabled={reading} onClick={() => zipInput.current?.click()}>Upload ZIP</Button>
              </>} />
          )}
        </Field>}

        {!single && drafts.length > 0 && fileTable}

        {single && drafts.map((d) => (
          <section key={d.id} className="ds-upload__item" aria-label={d.path}>
            <Field label="File" required>
              <FileChip name={d.content.name} onRemove={() => remove(d.id)} />
            </Field>
            {conflicts.has(d.id) && <Message tone="error">This path already exists for the same Cut. Change the Cut or remove the file.</Message>}
            <div className="app-form__row2">
              <Input label="Dataset name" required value={d.name}
                error={submitted && !d.name.trim() ? 'Enter a dataset name.' : ''} onChange={(e) => update(d.id, { name: e.target.value })} />
              <Input label="Cut" placeholder="Optional" maxLength={64} value={d.cut} onChange={(e) => update(d.id, { cut: e.target.value })} />
            </div>
            <div className="app-form__row2">
              <ValidityPicker dateOnly clearable label="Data cutoff date" aria-label="Data cutoff date" placeholder="Optional"
                value={dateValue(d.date)} onChange={({ start }) => update(d.id, { date: start.slice(0, 10) })} />
              <Select label={spec.label} aria-label={spec.label} value={d.spec || NO_SPEC} options={specOptions}
                onChange={(value) => update(d.id, { spec: value === NO_SPEC ? '' : value })} />
            </div>
            {mode === 'PROD' && (
              <Select label="Blinding protection" aria-label="Blinding protection" required placeholder="Select protection" options={PROTECTION}
                error={submitted && missingProtection(d) ? 'Select protection.' : ''} value={d.protection || undefined}
                onChange={(value) => update(d.id, { protection: value as Draft['protection'] })} />
            )}
          </section>
        ))}
        {single && drafts.length > 0 && fileError && <Message tone="error">{fileError}</Message>}
      </div>
    </Modal>
  );
}
