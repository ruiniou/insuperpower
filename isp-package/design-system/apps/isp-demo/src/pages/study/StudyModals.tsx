import './code-package-upload.css';
import './asset-version-drawer.css';
import { DeleteStudyModal } from './DeleteStudyModal';
import { useRef, useState } from 'react';
import { Button, Checkbox, ConfirmDialog, Field, Input, Message, Modal, MultiSelect, PickList, SegmentedControl, Select, Table, Textarea, Upload } from '@wiz/react';
import { ValidityPicker } from '@wiz/isp';
import { go } from '../../router';
import { AddMembersModal, ChangeBlindingModal, EditMemberModal, RemoveMemberModal, TransferAdminModal } from './MemberModals';
import { ArchiveStudyModal, RestoreStudyModal } from './ArchiveModals';
import { EnableBlindingModal, UnblindStudyModal } from './BlindingModals';
import { suggestNextVersion, VERSION_FORMAT_HINT } from '../../store/versions';
import { artifactTypeName, assetCategoryOf, CODE_TYPES, codeTrackOf, FILE_OK, hasDocumentRole, sameVersioningType, TYPE, SCOPES, uploadArtifactTypeName, versionOrigin } from '../../store/assets';
import { canMaintainAsset, canSeeAsset } from '../../store/assetPermissions';
import { hrefEvent, hrefStudy } from '../../store/actions';
import { baselineTag } from '../../store/baseline';
import { cutOf, SPACE, S } from '../../store/selectors';
import { DS_FILE_OK } from '../../store/actions';
import { archiveAssetVersion, assetVersionDependency, createEvent, defaultEventRefs, replaceAssetContent, savePinnedDatasets, sourceCandidates, SPEC_OF, specOptionsFor, uploadAsset, uploadDataset, type Errors } from '../../store/study';
import { closeModal, modalUi } from '../../store/ui';
import { readCodeFolder, readCodeZip, readDroppedCodePackage } from '../../store/codePackage';
import { useDb } from '../../store/store';
import { dDate } from '../../store/dates';
import type { Asset, CodePackageMember, PackageMode, PackageType, VersionRef } from '../../store/types';
import { addMembersToPackage, createDatasetPackage, DSP } from '../../store/datasetPackages';

const verOptions = (a: Asset) => a.versions.filter((v) => !v.archived).map((v, i) => ({ value: String(v.n), label: [v.label, baselineTag(a, v.n), i === 0 ? 'Latest' : ''].filter(Boolean).join(', ') }));
const initials = (n: string) => n.split(' ').map((x) => x[0]).join('').toUpperCase();

function Footer({ note, confirm, onConfirm, disabled }: { note?: string; confirm: string; onConfirm: () => void; disabled?: boolean }) {
  return (
    <>
      {note && <span className="app-modal-note">{note}</span>}
      <Button onClick={closeModal}>Cancel</Button>
      <Button variant="primary" disabled={disabled} onClick={onConfirm}>{confirm}</Button>
    </>
  );
}

/** Create Event：默认引用 Study 内的 SAP / CRF 最新版；创建后进入 Event Overview */
function CreateEventModal({ sid }: { sid: string }) {
  const db = useDb();
  const [f, setF] = useState(() => ({ name: '', goal: '', scope: 'EXPLORATORY', reason: '', refs: defaultEventRefs(sid) }));
  const [er, setEr] = useState<Errors>({});
  const assets = S.assetsOf(sid).filter((asset) => asset.versions.some((version) => !version.archived));
  const nSel = Object.keys(f.refs).length;
  const toggle = (id: string, on: boolean) => setF((p) => { const refs = { ...p.refs }; const version = on ? S.asset(id)?.versions.find((entry) => !entry.archived) : undefined; if (version) refs[id] = version.n; else delete refs[id]; return { ...p, refs }; });
  const submit = () => {
    const r = createEvent({ sid, ...f });
    if ('errors' in r) { setEr(r.errors); return; }
    closeModal(); go(hrefEvent(r.id, 'overview'));
  };
  return (
    <Modal title="New Event" width={600} onClose={closeModal} footer={<Footer confirm="Create Event" onConfirm={submit} />}>
      <div className="app-form">
        {er.form && <Message tone="error">{er.form}</Message>}
        <Input label="Event Name" required placeholder="e.g. Primary Analysis" maxLength={200} autoFocus value={f.name} error={er.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <Textarea label="Analysis Objective" rows={2} maxLength={1000} placeholder="What this Event should answer" value={f.goal} onChange={(e) => setF({ ...f, goal: e.target.value })} />
        <div className="app-form__row2">
          <Select label="Analysis Scope" options={SCOPES.map(([value, label]) => ({ value, label }))} value={f.scope} onChange={(v) => setF({ ...f, scope: v })} />
          <Field label="Event Owner"><span className="app-owner">{db.me.name}</span></Field>
        </div>
        <Field label={<>Reference Existing Assets{nSel > 0 && <span className="app-lcn">{nSel}</span>}</>}>
          {assets.length ? (
            <PickList aria-label="Reference Existing Assets" columns={[{ header: 'Asset' }, { header: 'Version', width: '150px' }]} selected={Object.keys(f.refs)} onToggle={toggle}
              items={assets.map((a) => ({
                id: a.id, label: 'Reference ' + a.name,
                cells: [a.name, a.id in f.refs ? <Select key="v" size="small" aria-label={'Version of ' + a.name} options={verOptions(a)} value={String(f.refs[a.id])} onChange={(v) => setF((p) => ({ ...p, refs: { ...p.refs, [a.id]: +v } }))} /> : ''],
              }))} />
          ) : <Message tone="info">This Study has no assets yet. Upload files first, then create the Event.</Message>}
        </Field>
        <Textarea label="Reason for Change" required rows={2} maxLength={1000} placeholder="Why this Event is needed" value={f.reason} error={er.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      </div>
    </Modal>
  );
}

type PackageInput = 'folder' | 'zip';

/**
 * Upload File / Upload Package（对齐 PM Demo register 表单）：
 * Artifact Type → [Raw: Document type] → [Artifact to version] → [Protocol/SAP: Document role] → [Code: Code track]
 * → 文件 / Package input + Package name → Version → Generated on / Effective date → Source note → [Source versions]。
 * 同版替换（replaceVersion）只读展示原版本属性，只换内容。
 */
function UploadAssetModal({ sid, assetId: assetId0, code: code0, replaceVersion }: { sid: string; assetId: string | null; code: string; replaceVersion?: number }) {
  const replacing = replaceVersion !== undefined;
  const a0 = assetId0 ? S.asset(assetId0) ?? null : null;
  const [original] = useState(() => a0 && replacing ? S.vOf(a0, replaceVersion) : undefined);
  const cat = assetCategoryOf(a0?.code ?? code0);
  const categoryVersions = (code: string) => S.assetsOf(sid)
    .filter((asset) => sameVersioningType(asset.code, code) && canSeeAsset(asset)).flatMap((asset) => asset.versions);
  const [f, setF] = useState(() => ({
    code: a0?.code ?? code0, assetId: assetId0, name: a0?.name ?? '', fileName: '', fileContent: undefined as File | undefined,
    version: suggestNextVersion(a0 ? a0.versions : categoryVersions(code0)), editedVersion: false,
    amendment: false, generatedOn: '', effectiveDate: '', sourceNote: '', sourceVersions: [] as VersionRef[],
  }));
  const [er, setEr] = useState<Errors>({});
  const [packageInput, setPackageInput] = useState<PackageInput>('folder');
  const [selectedPackage, setSelectedPackage] = useState<{ name: string; members: CodePackageMember[] } | null>(null);
  const [reading, setReading] = useState(false);
  const folderInput = useRef<HTMLInputElement | null>(null);
  const zipInput = useRef<HTMLInputElement>(null);
  const a = f.assetId ? S.asset(f.assetId) ?? null : null;
  const packageUpload = Object.hasOwn(CODE_TYPES, f.code);
  const documentRole = hasDocumentRole(f.code);
  const codeTrack = codeTrackOf(f.code);
  const rawTypes = cat?.id === 'RAW_DATA_SPEC' ? (cat.uploadCodes ?? cat.codes).filter((code) => canMaintainAsset(sid, code)) : [];
  // Artifact to version：同类型、有 Maintain 权限且仍有未归档版本的既有 Artifact
  const targets = replacing ? [] : S.assetsOf(sid).filter((asset) => sameVersioningType(asset.code, f.code)
    && canMaintainAsset(sid, asset.code) && asset.versions.some((version) => !version.archived));
  const targetLabel = (asset: Asset) => {
    const latest = asset.versions.find((version) => !version.archived)!;
    return `${packageUpload ? asset.name : latest.file || asset.name} · ${latest.label}`;
  };
  const sources = replacing ? [] : sourceCandidates(sid, f.code, f.assetId);
  const refKey = ({ assetId: id, n }: VersionRef) => id + ':' + n;
  const fromKey = (key: string): VersionRef => { const i = key.lastIndexOf(':'); return { assetId: key.slice(0, i), n: Number(key.slice(i + 1)) }; };
  const NEW_ARTIFACT = '__new';

  const selectTarget = (value: string) => {
    const target = value === NEW_ARTIFACT ? null : S.asset(value) ?? null;
    setF((cur) => ({
      ...cur, assetId: target?.id ?? null, code: target?.code ?? cur.code,
      name: target ? target.name : packageUpload ? (selectedPackage?.name ?? '') : cur.fileName.replace(/\.[^.]+$/, ''),
      sourceVersions: cur.sourceVersions.filter((ref) => ref.assetId !== target?.id),
      ...(!cur.editedVersion && { version: suggestNextVersion(target ? target.versions : categoryVersions(cur.code)) }),
    }));
    setEr({});
  };
  const selectRawType = (code: string) => {
    setF((cur) => ({ ...cur, code, assetId: null, sourceVersions: [],
      ...(!cur.editedVersion && { version: suggestNextVersion(categoryVersions(code)) }) }));
    setEr({});
  };
  const loadPackage = async (load: () => Promise<{ name: string; members: CodePackageMember[] }>) => {
    if (reading) return;
    setSelectedPackage(null);
    setReading(true);
    setEr((current) => ({ ...current, file: '' }));
    try {
      const loaded = await load();
      setSelectedPackage(loaded);
      // 新建时 Package name 为空则取文件夹 / ZIP 名（PM Demo）
      setF((cur) => (cur.assetId || cur.name.trim() ? cur : { ...cur, name: loaded.name.replace(/\.zip$/i, '') }));
    } catch (error) {
      setEr((current) => ({ ...current, file: error instanceof Error && error.message
        ? error.message : 'Could not read the selected package.' }));
    } finally {
      setReading(false);
    }
  };
  const submit = () => {
    const content = { fileName: f.fileName, fileContent: f.fileContent, packageMembers: selectedPackage?.members };
    if (replacing && (!assetId0 || !original)) {
      setEr({ form: 'This version is unavailable. Close the form and open it again.' });
      return;
    }
    const r = replacing
      ? replaceAssetContent(sid, assetId0!, original!, content)
      : uploadAsset({ sid, assetId: f.assetId, code: f.code, name: f.name, meta: {}, reason: '', version: f.version,
        amendment: f.amendment, generatedOn: f.generatedOn, effectiveDate: f.effectiveDate, sourceNote: f.sourceNote, sourceVersions: f.sourceVersions, ...content });
    if ('errors' in r) { setEr(r.errors); return; }
    closeModal();
    go(hrefStudy(sid, 'asset'), { drawer: { kind: 'assetV', id: r.asset.id, n: r.versionNumber } });
  };
  const uploadTitle = packageUpload ? 'Upload Package' : 'Upload File';

  const packageField = (
    <>
      {!replacing && (
        <Field label="Package input">
          <SegmentedControl aria-label="Package input" value={packageInput}
            items={[{ value: 'folder', label: 'Folder' }, { value: 'zip', label: 'ZIP file' }]}
            onChange={(value) => { setPackageInput(value as PackageInput); setSelectedPackage(null); setEr((cur) => ({ ...cur, file: '' })); }} />
        </Field>
      )}
      <Field label={replacing ? 'Replacement package' : packageInput === 'zip' ? 'ZIP file' : 'Folder'} required error={er.file}>
        <div className="code-package-upload">
          <input ref={(element) => {
            folderInput.current = element;
            element?.setAttribute('webkitdirectory', '');
          }} type="file" hidden multiple disabled={reading}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = '';
              if (!files.length) return;
              void loadPackage(async () => ({
                name: files[0].webkitRelativePath.split('/')[0] || files[0].name,
                members: await readCodeFolder(files),
              }));
            }} />
          <input ref={zipInput} type="file" hidden accept=".zip" disabled={reading}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void loadPackage(async () => ({ name: file.name, members: await readCodeZip(file) }));
            }} />
          <Upload className="study-upload__zone" multiple={false} disabled={reading} invalid={!!er.file}
            title={reading ? 'Checking package…' : replacing ? 'Drop one folder or ZIP file' : packageInput === 'zip' ? 'Drop one ZIP file' : 'Drop one folder'}
            hint="1–100 files, up to 512 KB total. ZIP files must also be 512 KB or smaller and unencrypted."
            files={selectedPackage ? [selectedPackage.name] : []}
            onFilesChange={(files) => {
              if (files.length) return;
              setSelectedPackage(null);
              setEr((current) => ({ ...current, file: '' }));
            }}
            onFilesDrop={(data) => { void loadPackage(() => readDroppedCodePackage(data)); }}
            browseActions={<>
              {(replacing || packageInput === 'folder') && <Button size="small" disabled={reading} onClick={() => folderInput.current?.click()}>Choose folder</Button>}
              {(replacing || packageInput === 'zip') && <Button size="small" disabled={reading} onClick={() => zipInput.current?.click()}>Choose ZIP file</Button>}
            </>} />
        </div>
      </Field>
      {selectedPackage && (
        <Table variant="plain" columnLayout="fixed" aria-label="Package files" rows={selectedPackage.members}
          columns={[
            { key: 'path', header: 'Relative path', render: (_value, member: CodePackageMember) => <span className="app-ell" title={member.path}>{member.path}</span> },
            { key: 'size', header: 'Size', width: 120, align: 'right', render: (_value, member: CodePackageMember) => `${member.size.toLocaleString()} bytes` },
          ]} />
      )}
    </>
  );

  const fileField = (
    <Field label={replacing ? 'Replacement file' : 'File'} required error={er.file} hint={'Allowed: ' + FILE_OK.map((x) => '.' + x).join(' ')}>
      <Upload className="study-upload__zone" multiple={false} title="Drop a file or browse"
        hint={'Allowed: ' + FILE_OK.map((ext) => '.' + ext).join(', ')}
        accept={FILE_OK.map((ext) => '.' + ext).join(',')} files={f.fileName ? [f.fileName] : []} invalid={!!er.file}
        onFilesChange={(files) => {
          if (files.length) return;
          setF((current) => ({ ...current, fileName: '', fileContent: undefined, name: current.assetId ? current.name : '' }));
          setEr((current) => ({ ...current, file: '' }));
        }}
        onFilesPick={([file]) => {
          // 新建 Artifact 名称取自文件名（PM Demo 无单独 Name 字段）
          setF((current) => ({ ...current, fileName: file.name, fileContent: file, name: current.assetId ? current.name : file.name.replace(/\.[^.]+$/, '') }));
          setEr((current) => ({ ...current, file: '', name: '' }));
        }} />
    </Field>
  );

  if (replacing) {
    return (
      <Modal title="Update File" width={600} onClose={closeModal}
        footer={<Footer note="Replaces the content of this version. The version number stays the same." confirm="Save File" onConfirm={submit} disabled={reading} />}>
        <div className="app-form">
          {er.form && <Message tone="error">{er.form}</Message>}
          <Input label="Artifact Type" readOnly value={a0 ? artifactTypeName(a0.code) : ''} />
          <Input label={packageUpload ? 'Package name' : 'File'} readOnly value={(packageUpload ? a0?.name : original?.file || a0?.name) ?? ''} />
          <Input label="Version" readOnly value={original?.label ?? ''} />
          {original && <div className="app-form__row2">
            <Input label="Generated on" readOnly value={dDate(original.generatedOn) || '—'} />
            <Input label="Effective date" readOnly value={dDate(original.effectiveDate ?? original.meta?.['Effective date']) || '—'} />
          </div>}
          {a0 && original && <Input label="Origin" readOnly value={versionOrigin(a0, original)} />}
          {original && documentRole && <Input label="Document role" readOnly value={original.amendment ? 'Amendment' : 'Sub-version'} />}
          {codeTrack && <Input label="Code track" readOnly value={codeTrack} />}
          {packageUpload ? packageField : fileField}
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={uploadTitle} width={600} onClose={closeModal}
      footer={<Footer confirm={uploadTitle} onConfirm={submit} disabled={reading || !f.code} />}>
      <div className="app-form">
        {er.form && <Message tone="error">{er.form}</Message>}
        <Input label="Artifact Type" readOnly value={uploadArtifactTypeName(f.code)} error={er.code} />
        {rawTypes.length > 0 && !f.assetId && (
          <Select label="Document type" aria-label="Document type" value={f.code} onChange={selectRawType}
            options={rawTypes.map((code) => ({ value: code, label: TYPE(code)?.name ?? code }))} />
        )}
        {targets.length > 0 && (
          <Select label="Artifact to version" aria-label="Artifact to version" value={f.assetId ?? NEW_ARTIFACT} onChange={selectTarget}
            options={[{ value: NEW_ARTIFACT, label: 'Register a new artifact' }, ...targets.map((asset) => ({ value: asset.id, label: targetLabel(asset) }))]} />
        )}
        {documentRole && (
          <Select label="Document role" aria-label="Document role" value={f.amendment ? 'Amendment' : 'Sub-version'} options={['Sub-version', 'Amendment']}
            onChange={(value) => setF({ ...f, amendment: value === 'Amendment' })} />
        )}
        {codeTrack && <Input label="Code track" readOnly value={codeTrack} />}
        {packageUpload ? <>
          {packageField}
          {a ? <Input label="Package name" readOnly value={a.name} />
            : <Input label="Package name" required value={f.name} error={er.name} onChange={(event) => setF({ ...f, name: event.target.value })} />}
        </> : fileField}
        <Input label="Version" required value={f.version} hint={VERSION_FORMAT_HINT} error={er.version}
          onChange={(event) => { setF({ ...f, version: event.target.value, editedVersion: true }); setEr({ ...er, version: '' }); }} />
        <div className="app-form__row2">
          <ValidityPicker dateOnly clearable label="Generated on" aria-label="Generated on" placeholder="Select date" error={er.generatedOn}
            value={{ start: f.generatedOn ? f.generatedOn + 'T00:00' : '', end: null }}
            onChange={({ start }) => { setF((cur) => ({ ...cur, generatedOn: start.slice(0, 10) })); setEr((cur) => ({ ...cur, generatedOn: '' })); }} />
          <ValidityPicker dateOnly clearable label="Effective date" aria-label="Effective date" placeholder="Select date" error={er.effectiveDate}
            value={{ start: f.effectiveDate ? f.effectiveDate + 'T00:00' : '', end: null }}
            onChange={({ start }) => { setF((cur) => ({ ...cur, effectiveDate: start.slice(0, 10) })); setEr((cur) => ({ ...cur, effectiveDate: '' })); }} />
        </div>
        <Input label="Source note" maxLength={1000} value={f.sourceNote}
          onChange={(event) => setF({ ...f, sourceNote: event.target.value })} />
        {sources.length > 0 && (
          <MultiSelect label="Source versions" searchable value={f.sourceVersions.map(refKey)} error={er.sourceVersions}
            options={sources.map(({ ref, asset, version }) => ({ value: refKey(ref), label: `${asset.name} ${version.label} · ${artifactTypeName(asset.code)}` }))}
            onChange={(values) => { setF({ ...f, sourceVersions: values.map(fromKey) }); setEr({ ...er, sourceVersions: '' }); }} />
        )}
      </div>
    </Modal>
  );
}

const NO_SPEC = '__none';
/** Upload Dataset：模式无默认值、不从文件名推断；版本号由上传者填写 */
function UploadDatasetModal({ sid, dsId, mode: mode0 }: { sid: string; dsId: string | null; mode: string }) {
  useDb();
  const d = dsId ? S.ds(dsId) ?? null : null;
  const [f, setF] = useState({ name: d ? d.name : '', cat: d ? d.cat : 'RawData', mode: d ? SPACE(d.space)!.mode : mode0, version: '', cut: '', spec: '', fileName: '', reason: '' });
  const [er, setEr] = useState<Errors>({});
  const specs = specOptionsFor(sid, f.cat);
  const submit = () => {
    const r = uploadDataset({ sid, dsId, ...f });
    if ('errors' in r) { setEr(r.errors); return; }
    closeModal(); go(hrefStudy(sid, 'dataset', r.space), { drawer: { kind: 'dsV', id: r.ds.id } });
  };
  return (
    <Modal title={d ? 'Upload new version' : 'Upload Dataset'} width={600} onClose={closeModal}
      footer={<Footer confirm={d ? 'Upload version' : 'Upload Dataset'} onConfirm={submit} />}>
      <div className="app-form">
        {er.form && <Message tone="error">{er.form}</Message>}
        <Input label="Dataset name" placeholder="Uses the file name if empty" readOnly={!!d} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <div className="app-form__row2">
          {d ? <>
            <Input label="Data type" readOnly value={f.cat} />
            <Input label="Mode" readOnly value={f.mode} />
          </> : <>
            <Select label="Data type" required options={['RawData', 'SDTM', 'ADaM']} value={f.cat} onChange={(v) => setF({ ...f, cat: v, spec: '' })} />
            <Select label="Mode" required placeholder="Select mode…" options={['Dummy', 'Synthetic', 'PROD']} value={f.mode} error={er.mode}
              onChange={(v) => { setF({ ...f, mode: v }); setEr({ ...er, mode: '' }); }} />
          </>}
        </div>
        {!d && <span className="app-hint">Mode is never inferred from the file name.</span>}
        <div className="app-form__row2">
          <Input label="Version" required maxLength={64} value={f.version} hint={VERSION_FORMAT_HINT} error={er.version} onChange={(e) => { setF({ ...f, version: e.target.value }); setEr({ ...er, version: '' }); }} />
          <Input label="Cut" placeholder="e.g. C01" maxLength={64} value={f.cut} onChange={(e) => setF({ ...f, cut: e.target.value })} />
        </div>
        {specs.length > 0 && <Select label={SPEC_OF[f.cat].label} placeholder="None" options={[{ value: NO_SPEC, label: 'None' }, ...specs.map((x) => ({ value: x, label: x }))]} value={f.spec || undefined} onChange={(v) => setF({ ...f, spec: v === NO_SPEC ? '' : v })} />}
        <Field label="Data file" required error={er.file} hint={'Allowed: ' + DS_FILE_OK.map((x) => '.' + x).join(' ')}>
          <Upload className="study-upload__zone" multiple={false} selectedInZone title="Drop a file or browse"
            hint={'Allowed: ' + DS_FILE_OK.map((ext) => '.' + ext).join(', ')}
            accept={DS_FILE_OK.map((ext) => '.' + ext).join(',')} files={f.fileName ? [f.fileName] : []} invalid={!!er.file}
            onFilesChange={([fileName = '']) => {
              setF((current) => ({ ...current, fileName }));
              setEr((current) => ({ ...current, file: '' }));
            }} />
        </Field>
        <Textarea label="Reason" rows={2} maxLength={1000} placeholder='Defaults to "Data intake"' value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
      </div>
    </Modal>
  );
}

/** Dataset Package 上传：pkgId 为空新建 Package；非空则给已有 Package 追加 Member（登记审计，不产生新版本） */
interface MemberDraft { file: File; datasetName: string; cut: string; specVersionId: string; blindingProtection: '' | 'blinded' | 'unblinded' }
function UploadDatasetPackageModal({ sid, type, mode, pkgId }: { sid: string; type: PackageType; mode: PackageMode; pkgId: string | null }) {
  useDb();
  const pkg = pkgId ? DSP.package(pkgId) ?? null : null;
  const [packageName, setPackageName] = useState(pkg?.packageName ?? '');
  const [drafts, setDrafts] = useState<MemberDraft[]>([]);
  const [err, setErr] = useState('');

  const onPick = (files: File[]) => setDrafts((d) => [...d, ...files.map((file) => ({
    file, datasetName: file.name.replace(/\.[^.]+$/, ''), cut: '', specVersionId: '', blindingProtection: '' as const,
  }))]);
  const update = (i: number, patch: Partial<MemberDraft>) => setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  const submit = () => {
    if (!pkg && !packageName.trim()) { setErr('Package name is required.'); return; }
    if (!drafts.length) { setErr('Select at least one file; each becomes one dataset member.'); return; }
    const members = drafts.map((d) => ({
      datasetName: d.datasetName.trim() || d.file.name,
      originalFileName: d.file.name,
      relativePath: './' + d.file.name,
      cut: d.cut.trim() || undefined,
      specVersionId: d.specVersionId.trim() || undefined,
      blindingProtection: mode === 'PROD' && d.blindingProtection ? d.blindingProtection : undefined,
    }));
    if (pkg) addMembersToPackage(pkg.id, members);
    else createDatasetPackage({ sid, packageName: packageName.trim(), type, mode, members });
    closeModal();
  };

  return (
    <Modal title={pkg ? 'Add Members' : 'Upload Package'} width={640} onClose={closeModal}
      footer={<Footer confirm={pkg ? 'Add members' : 'Upload Package'} onConfirm={submit} />}>
      <div className="app-form">
        {err && <Message tone="error">{err}</Message>}
        {pkg ? <Input label="Package" readOnly value={pkg.packageName} /> : (
          <Input label="Package name" required value={packageName} onChange={(e) => setPackageName(e.target.value)} />
        )}
        <div className="app-form__row2">
          <Input label="Type" readOnly value={type} />
          <Input label="Mode" readOnly value={mode} />
        </div>
        <Field label="Files" required hint="Select one or more files; each becomes one dataset member below.">
          <Upload multiple showFiles={false} title="Drop files or browse" hint="Each file becomes one dataset member."
            onFilesPick={onPick} />
        </Field>
        {drafts.map((d, i) => (
          <div key={i} className="app-form__row2">
            <Input label={i === 0 ? 'Dataset name' : undefined} value={d.datasetName} onChange={(e) => update(i, { datasetName: e.target.value })} />
            <Input label={i === 0 ? 'Cut' : undefined} placeholder="e.g. C01" value={d.cut} onChange={(e) => update(i, { cut: e.target.value })} />
          </div>
        ))}
        {drafts.map((d, i) => mode === 'PROD' ? (
          <Select key={i} label={`Blinding protection — ${d.datasetName || d.file.name}`} placeholder="Not set"
            options={[{ value: 'blinded', label: 'Blinded' }, { value: 'unblinded', label: 'Unblinded' }]}
            value={d.blindingProtection || undefined} onChange={(v) => update(i, { blindingProtection: v as 'blinded' | 'unblinded' })} />
        ) : null)}
      </div>
    </Modal>
  );
}

/** Choose datasets：Event 在当前 Mode 下固定数据集与版本。Mode 由入口传入，弹窗内不切换；保存只改本 Mode 的固定 */
function ChooseDatasetsModal({ eid, space }: { eid: string; space: string }) {
  const e = S.event(eid)!, sp = SPACE(space) ?? SPACE('dummy')!;
  const list = S.datasetsOf(e.studyId, sp.key);
  const [pick, setPick] = useState<Record<string, number>>(() => Object.fromEntries(list.filter((d) => e.refs.datasets[d.id]).map((d) => [d.id, e.refs.datasets[d.id].v])));
  const save = () => { savePinnedDatasets(eid, sp.key, pick); closeModal(); };
  return (
    <Modal title="Choose datasets" width={640} onClose={closeModal}
      footer={<><Button onClick={closeModal}>Cancel</Button><Button variant="primary" onClick={save}>Save datasets</Button></>}>
      <div className="app-form">
        <span className="app-hint">{sp.name} datasets</span>
        {list.length === 0 ? <span className="app-hint">No datasets in this mode yet.</span> : (
          <div className="ds-pick" role="table" aria-label="Datasets">
            <div className="ds-pick__row ds-pick__row--head" role="row"><span /><span role="columnheader">Dataset</span><span role="columnheader">Type</span><span role="columnheader">Version</span></div>
            {list.map((d) => {
              const on = d.id in pick;
              return (
                <div key={d.id} className="ds-pick__row" role="row">
                  <Checkbox aria-label={'Pin ' + d.name} checked={on} onChange={(c) => { const n = { ...pick }; if (c) n[d.id] = S.latest(d).n; else delete n[d.id]; setPick(n); }} />
                  <span className="ds-name"><span className="app-mono app-ell">{d.name}</span><small className="app-ell">{d.label}</small></span>
                  <span className="app-sm">{d.cat}</span>
                  <Select aria-label={'Version of ' + d.name} value={String(on ? pick[d.id] : S.latest(d).n)} disabled={!on}
                    options={d.versions.map((v) => ({ value: String(v.n), label: cutOf(v) ? `${v.label} (Cut ${cutOf(v)})` : v.label }))}
                    onChange={(v) => setPick({ ...pick, [d.id]: Number(v) })} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

function ArchiveAssetVersionModal({ sid, assetId, n }: { sid: string; assetId: string; n: number }) {
  const [error, setError] = useState('');
  const asset = S.asset(assetId);
  const version = asset && S.vOf(asset, n);
  if (!asset || !version) return null;
  // 被 Active Event 引用时只说明原因、只给 Close；提交时 store 再次复核（ISP-249 §3.2 / §3.5）
  const blocked = Boolean(assetVersionDependency(asset, n, 'archive'));
  const confirm = () => {
    const result = archiveAssetVersion(sid, assetId, n);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    closeModal();
  };
  return <ConfirmDialog
    title="Archive Version?"
    description={blocked ? 'This version is referenced by an active Event. Archive is unavailable.'
      : error || 'This version will stay in history and become unavailable for future Event selection.'}
    confirmLabel="Archive version" cancelLabel={blocked ? 'Close' : 'Cancel'} showConfirm={!blocked}
    onConfirm={confirm} onCancel={closeModal}>
    <dl className="asset-drawer__metadata asset-archive__target">
      <dt>File</dt><dd>{version.file || asset.name}</dd>
      <dt>Version</dt><dd>{version.label}</dd>
    </dl>
  </ConfirmDialog>;
}

export function StudyModals() {
  useDb();
  const m = modalUi.modal;
  if (!m) return null;
  const key = JSON.stringify(m);
  if (m.kind === 'enableBlinding') return <EnableBlindingModal key={key} sid={m.sid} />;
  if (m.kind === 'unblindStudy') return <UnblindStudyModal key={key} sid={m.sid} />;
  if (m.kind === 'createEvent') return <CreateEventModal key={key} sid={m.sid} />;
  if (m.kind === 'uploadAsset') return <UploadAssetModal key={key} sid={m.sid} assetId={m.assetId} code={m.code} replaceVersion={m.replaceVersion} />;
  if (m.kind === 'chooseDatasets') return <ChooseDatasetsModal key={key} eid={m.eid} space={m.space} />;
  if (m.kind === 'addMembers') return <AddMembersModal key={key} sid={m.sid} userId={m.userId} />;
  if (m.kind === 'editMember') return <EditMemberModal key={key} sid={m.sid} memberId={m.memberId} />;
  if (m.kind === 'changeBlinding') return <ChangeBlindingModal key={key} sid={m.sid} memberId={m.memberId} />;
  if (m.kind === 'transferAdmin') return <TransferAdminModal key={key} sid={m.sid} />;
  if (m.kind === 'removeMember') return <RemoveMemberModal key={key} sid={m.sid} memberId={m.memberId} />;
  if (m.kind === 'deleteStudy') return <DeleteStudyModal key={key} sid={m.sid} />;
  if (m.kind === 'archiveAssetVersion') return <ArchiveAssetVersionModal key={key} sid={m.sid} assetId={m.assetId} n={m.n} />;
  if (m.kind === 'archiveStudy') return <ArchiveStudyModal key={key} sid={m.sid} />;
  if (m.kind === 'restoreStudy') return <RestoreStudyModal key={key} sid={m.sid} />;
  if (m.kind === 'uploadDatasetPackage') return <UploadDatasetPackageModal key={key} sid={m.sid} type={m.type} mode={m.mode} pkgId={m.pkgId} />;
  return <UploadDatasetModal key={key} sid={m.sid} dsId={m.dsId} mode={m.mode} />;
}
