import { assetDownloadFile } from './assetDownload';
import { suggestNextVersion } from './versions';
import { afterEach, beforeEach } from 'vitest';
import { DOWN, NODES } from './config';
import { btnFor, ovCtx } from './flow';
import { ovDoReplace, ovKeep, ovLock, ovRun, ovStartOrFix, quickUploadDs } from './actions';
import { attentionRows, inputsGroups, nodeCard, popoverFor } from './overview';
import { baselinesOf, baselineUsers, slotCarriedFrom } from './baseline';
import { cutOf, S, specOf, vLabelBl, wfInfo } from './selectors';
import { archiveAssetVersion, createEvent, defaultEventRefs, replaceAssetContent, savePinnedDatasets, sourceCandidates, specOptionsFor, uploadAsset, uploadDataset } from './study';
import { getDb, resetDb, setToastHandler } from './store';
import { activeMembers, addMembers, emptyMemberRow, evKey, memberCount, memberOf, membersOf, removalImpact, removeMember, sortMembers, updateMember, validateMemberRow, wfKey, peopleOf, changeBlinding, transferStudyAdmin, canAddMembers } from './members';
import { can, DUTIES, session, setDuty } from './role';
import { auditOf } from './audit';

let toasts: string[] = [];
beforeEach(() => { vi.useFakeTimers(); resetDb(); toasts = []; setToastHandler((m) => toasts.push(m)); });
afterEach(() => { vi.useRealTimers(); });
const evt = (id = 'EVT-001') => S.event(id)!;

describe('展示状态派生（empty → ready / todo）', () => {
  it('EVT-001：toc/shell/prodCode locked，qcCode stale，prodResult 的上游 locked → ready，qcResult 上游未 locked → todo', () => {
    const C = ovCtx(evt());
    expect(NODES.map((n) => C.disp(n.id))).toEqual(['locked', 'locked', 'locked', 'stale', 'ready', 'todo', 'todo']);
  });
  it('计数与 Caption', () => {
    const C = ovCtx(evt());
    const n = (id: string) => NODES.find((x) => x.id === id)!;
    expect(C.countOf(n('toc'))).toBe('24/24');
    expect(C.countOf(n('prodResult'))).toBe('0/24');
    expect(C.countOf(n('pkg'))).toBe('');
    expect(C.captionOf(n('toc'))).toBe('Locked v2');
    expect(C.captionOf(n('qcCode'))).toBe('Update available v1');
  });
  it('按钮文案', () => {
    const C = ovCtx(evt());
    expect(btnFor(C, 'toc').text).toBe('Open file');
    expect(btnFor(C, 'qcCode').text).toBe('Update');
    expect(btnFor(C, 'prodResult')).toEqual({ text: 'Start', primary: true });
    expect(btnFor(C, 'qcResult').text).toBe('Check inputs');
  });
});

describe('替换文件（ovDoReplace）', () => {
  it('新版本 +1，只标直接下游且当前为 Locked 的节点为 Stale，不连带更下游', () => {
    const e = evt(); // shell locked v2，下游 prodCode locked、qcCode 已 stale
    ovDoReplace(e, 'shell');
    expect(e.flow.ver.shell).toBe(3);
    expect(e.flow.st.prodCode).toBe('stale');
    expect(e.flow.note.prodCode).toBe('Mock Shell v3 available');
    expect(e.flow.st.prodResult).toBe('empty');
    expect(toasts.at(-1)).toBe('Mock Shell v3 uploaded, Prod Code, QC Code update available');
  });
  it('直接下游为 Running / Review 时不标 Stale', () => {
    const e = evt('EVT-002'); // shell locked，prodCode empty
    e.flow.st.prodCode = 'review';
    ovDoReplace(e, 'shell');
    expect(e.flow.st.prodCode).toBe('review');
  });
  it('无下游受影响时 toast 不带 update available', () => {
    const e = evt('EVT-002');
    ovDoReplace(e, 'shell');
    expect(e.flow.st.prodCode).toBe('empty');
    expect(toasts.at(-1)).toBe('Mock Shell v2 uploaded'); // EVT-002 的 Shell 初始 v1
  });
});

describe('Update / Keep / Run / Lock', () => {
  it('Keep：回到 Locked，版本号不变，清除提示', () => {
    const e = evt();
    ovKeep(e, 'qcCode');
    expect(e.flow.st.qcCode).toBe('locked');
    expect(e.flow.ver.qcCode).toBe(1);
    expect(e.flow.note.qcCode).toBeUndefined();
    expect(toasts.at(-1)).toBe('Kept QC Code v1, decision recorded');
  });
  it('Update（stale）→ Running → 进度每 380ms +3 → 24/24 进入 Review；Lock 后版本号 +1', () => {
    const e = evt();
    ovRun(e, 'qcCode');
    expect(e.flow.st.qcCode).toBe('running');
    expect(e.flow.regen.qcCode).toBe(true);
    vi.advanceTimersByTime(380);
    expect(e.flow.prog.qcCode).toBe(3);
    vi.advanceTimersByTime(380 * 7);
    expect(e.flow.prog.qcCode).toBe(24);
    expect(e.flow.st.qcCode).toBe('review');
    ovLock(e, 'qcCode');
    expect(e.flow.st.qcCode).toBe('locked');
    expect(e.flow.ver.qcCode).toBe(2);
    expect(e.flow.regen.qcCode).toBe(false);
    expect(toasts.at(-1)).toBe('QC Code locked');
  });
  it('首次 Run（非 stale）Lock 后版本号不变', () => {
    const e = evt();
    ovRun(e, 'prodResult');
    vi.advanceTimersByTime(380 * 8);
    expect(e.flow.st.prodResult).toBe('review');
    ovLock(e, 'prodResult');
    expect(e.flow.ver.prodResult).toBe(1);
    expect(ovCtx(e).disp('qcResult')).toBe('todo');
  });
  it('ovStartOrFix：ready 且无 Workflow → New Workflow；stale 上游未 locked → 提示且不运行；review 的 Package 无 Review', () => {
    const e3 = evt('EVT-003');
    e3.flow.st.toc = 'empty';
    expect(ovStartOrFix(e3, 'toc')).toBe('#/event/EVT-003/workflow/new');
    const e = evt();
    e.flow.st.shell = 'stale';
    expect(ovStartOrFix(e, 'qcCode')).toBeNull();
    expect(toasts.at(-1)).toBe('Update upstream steps first');
    expect(e.flow.st.qcCode).toBe('stale');
    e.flow.st.shell = 'locked';
    expect(ovStartOrFix(e, 'qcCode')).toBe('#/event/EVT-001/workflow/WF-02/qcCode');
    expect(e.flow.st.qcCode).toBe('running');
    e.flow.st.pkg = 'review';
    expect(ovStartOrFix(e, 'pkg')).toBeNull();
    expect(toasts.at(-1)).toBe('Package review is not in this prototype');
  });
  it('todo 点击提示缺哪些上游', () => {
    const e = evt();
    ovStartOrFix(e, 'pkg');
    expect(toasts.at(-1)).toBe('Waiting for Prod Result + QC Result');
  });
});

describe('Needs your attention（节点状态的投影）', () => {
  it('EVT-001 初始：Update(QC Code) → Ready(Prod Result) → Study', () => {
    const rows = attentionRows(evt(), ovCtx(evt()));
    expect(rows.map((r) => r.tag)).toEqual(['Update', 'Ready', 'Study']);
    expect(rows[0].title).toBe('QC Code can use Shell v2');
    expect(rows[0].keepLabel).toBe('Keep v1');
    expect(rows[1].primary).toBe(true);
    expect(rows[2].sub).toBe('SAP v3.0, ADSL v1.2. This Event stays on v2.0 and v1.1');
  });
  it('全部处理完显示为空（EVT-003 无引用更新、全 empty → 只有 Ready TOC）', () => {
    const e3 = evt('EVT-003');
    e3.flow.st.toc = 'empty';
    const rows = attentionRows(e3, ovCtx(e3));
    expect(rows.map((r) => r.tag)).toEqual(['Ready']);
  });
  it('Keep 后 Update 行消失', () => {
    const e = evt(); ovKeep(e, 'qcCode');
    expect(attentionRows(e, ovCtx(e)).some((r) => r.tag === 'Update')).toBe(false);
  });
});

describe('Inputs / 卡片行 / 气泡', () => {
  it('Inputs：SAP/Protocol/ADaM Spec 带 newer 提示；Datasets 汇总', () => {
    const g = inputsGroups(evt());
    expect(g.find((x) => x.label === 'Analysis plan')).toMatchObject({ text: 'SAP v2.0, Baseline v2.0', badge: 'v3.0 newer' });
    expect(g.find((x) => x.label === 'Datasets')).toMatchObject({ text: 'ADaM 3', badge: 'ADSL v1.2 newer' });
    expect(g.find((x) => x.label === 'CRF')).toMatchObject({ text: 'None pinned' });
  });
  it('stale 节点卡片只留前两行；locked 无主按钮', () => {
    const e = evt(); const C = ovCtx(e);
    const q = nodeCard(e, C, NODES.find((n) => n.id === 'qcCode')!);
    expect(q.rows).toHaveLength(2);
    expect(q.note).toBe('Shell v2 available');
    expect(nodeCard(e, C, NODES.find((n) => n.id === 'toc')!).showBtn).toBe(false);
  });
  it('气泡：e4 向上弹出，Latest run 与状态 Badge 随下游状态', () => {
    const e = evt(); const p = popoverFor(e, ovCtx(e), 'e4')!;
    expect(p.placement).toBe('above');
    expect(p.badge).toBe('Update available');
    expect(p.lines.at(-1)!.text).toBe('Built from an older input');
  });
  it('wfInfo 由节点状态派生', () => {
    const e = evt();
    expect(wfInfo(e, e.wfs[0]).status).toBe('Locked');
    expect(wfInfo(e, e.wfs[1]).status).toBe('Update available');
  });
  it('DOWN 与 NODES 的 inputs 互为反向', () => {
    NODES.forEach((n) => n.inputs.forEach((i) => expect(DOWN[i]).toContain(n.id)));
  });
});

describe('数据集槽位上传', () => {
  it('支持格式：新建 Dataset 并 pin；不支持格式 toast', () => {
    const e = evt('EVT-003');
    quickUploadDs(e, 'ADaM', 'adsl.xpt');
    expect(Object.keys(e.refs.datasets)).toHaveLength(1);
    expect(getDb().datasets.at(-1)!.name).toBe('ADSL');
    quickUploadDs(e, 'SDTM', 'dm.txt');
    expect(toasts.at(-1)).toMatch(/^Unsupported format/);
    expect(Object.keys(e.refs.datasets)).toHaveLength(1);
  });
});

describe('Study 页 MVP：职责与资料', () => {
  it('点位按职责与范围判定（5.4）：Study Admin 只在自己担任 Admin 的 Study 里生效', async () => {
    const { can } = await import('./role');
    const mine = S.study('STU-001')!, other = S.study('STU-002')!;
    expect(mine.admin).toBe(getDb().me.name);
    expect(can('event.create', { study: mine }, 'Study Admin')).toBe(true);
    expect(can('event.create', { study: other }, 'Study Admin')).toBe(false);
    expect(can('study.metadata.update', { study: other }, 'Study Admin')).toBe(false);
    expect(can('event.create', { study: mine }, 'System Owner')).toBe(false);
    expect(can('event.owner.transfer', { event: S.event('EVT-001')! }, 'System Owner')).toBe(false);
    expect(can('study.metadata.update', { study: other }, 'System Owner')).toBe(true);
    expect(can('study.create', {}, 'System Owner')).toBe(true);
    expect(['Study Admin', 'Event Owner', 'Member'].some((d) => can('study.create', {}, d as never))).toBe(false);
  });
  it('Event Owner 只对自己负责的 Event 有成员治理、Duplicate、归档', async () => {
    const { can } = await import('./role');
    const mineEvt = S.event('EVT-004')!, other = S.event('EVT-001')!;
    expect(mineEvt.owner).toBe(getDb().me.name);
    expect(can('event.archive', { event: mineEvt }, 'Event Owner')).toBe(true);
    expect(can('event.archive', { event: other }, 'Event Owner')).toBe(false);
    expect(can('event.owner.transfer', { event: mineEvt }, 'Event Owner')).toBe(false);
    expect(can('study.metadata.update', { study: S.study('STU-001')! }, 'Event Owner')).toBe(false);
    expect(can('event.archive', { event: mineEvt }, 'Member')).toBe(false);
  });
  it('修改资料：原因必填，通过后更新资料', async () => {
    const { updateStudyDetails } = await import('./study');
    const f = { name: 'NSCLC Renamed', desc: '', ta: 'Oncology', phase: 'Phase III', reason: '' };
    const bad = updateStudyDetails('STU-001', f);
    expect('errors' in bad && bad.errors.reason).toBeTruthy();
    expect(S.study('STU-001')!.name).toBe('NSCLC Phase III Trial');
    expect('ok' in updateStudyDetails('STU-001', { ...f, reason: 'Fix title' })).toBe(true);
    expect(S.study('STU-001')!.name).toBe('NSCLC Renamed');
  });
  it('新建 Study：创建者为 Study Admin，初始非盲、ACTIVE，成员数含创建者与初始成员', async () => {
    const { createStudy, emptyStudyForm } = await import('./study');
    const { setDuty } = await import('./role');
    setDuty('System Owner');
    const f = { ...emptyStudyForm(), id: 'ABC-001', name: 'Demo Study', members: [{ key: 1, userId: 'U-102', role: 'VIEW', attr: 'UNSET', validFrom: '2026-12-01T09:00', validUntil: '2027-01-01T09:00' }] };
    const r = createStudy(f);
    expect('id' in r).toBe(true);
    const s = S.study('ABC-001')!;
    expect([s.admin, s.blinding, s.lifecycle, memberCount('ABC-001')]).toEqual([getDb().me.name, 'Unblinded', 'ACTIVE', 2]);
    const ms = sortMembers(membersOf('ABC-001'));
    expect(ms.map((m) => [m.name, m.isAdmin, m.role, m.validUntil])).toEqual([['User Name', true, 'STAT', null], ['Li Wei', false, 'VIEW', '2027-01-01T09:00']]);
    expect(toasts.at(-1)).toBe('ABC-001 created');
  });
  it('新建 Study：编号归一化后重复被拒；无资格被拒；成员去重与日期校验', async () => {
    const { createStudy, emptyStudyForm, validateStudyForm } = await import('./study');
    const { setDuty } = await import('./role');
    const base = { ...emptyStudyForm(), name: 'X' };
    const nStudies = getDb().studies.length;
    setDuty('Study Admin');
    expect('errors' in createStudy({ ...base, id: 'NEW-1' }) && true).toBe(true);
    setDuty('System Owner');
    const dup = createStudy({ ...base, id: ' stu-００1 ' });
    expect('errors' in dup && dup.errors.id).toMatch(/unavailable/);
    expect(getDb().studies.length).toBe(nStudies);
    const m = (key: number, userId: string, validFrom: string, validUntil: string) => ({ key, userId, role: 'VIEW', attr: 'UNSET', validFrom, validUntil });
    const er = validateStudyForm({ ...base, id: 'N2', members: [m(1, 'U-102', '2026-12-02T09:00', '2026-12-02T09:00'), m(2, 'U-102', '', '2026-12-02T10:00')] });
    expect(er['m:1:to']).toMatch(/after start/);
    expect(er['m:2:user']).toMatch(/Already added/);
    expect(er['m:2:from']).toBeTruthy();
  });
  it('新建 Study：成员结束日期可空；创建者 Role 为空报错', async () => {
    const { emptyStudyForm, validateStudyForm } = await import('./study');
    const base = { ...emptyStudyForm(), id: 'N3', name: 'X' };
    expect(validateStudyForm({ ...base, members: [{ key: 1, userId: 'U-102', role: 'VIEW', attr: 'UNSET', validFrom: '2026-12-01T09:00', validUntil: '' }] })).toEqual({});
    expect(validateStudyForm({ ...base, role: '' }).role).toBe('Select a Role.');
  });
  it('交接 Event Owner：更新负责人；候选人来自本 Study', async () => {
    const { transferEventOwner } = await import('./study');
    expect(peopleOf('STU-001')).toEqual(expect.arrayContaining(['User Name', 'Li Wei', 'Chen Yu']));
    transferEventOwner('EVT-001', 'Chen Yu');
    expect(S.event('EVT-001')!.owner).toBe('Chen Yu');
    expect(toasts.at(-1)).toBe('Event Owner changed to Chen Yu');
  });
});

describe('Study Baseline', () => {
  it('种子：STU-001 Current v3.0，Protocol 沿用 from v2.0，SAP 不沿用；Current 被引用', () => {
    const list = baselinesOf('STU-001');
    expect(list.map((b) => b.label)).toEqual(['v3.0', 'v2.0', 'v1.0']);
    expect(slotCarriedFrom(list, 0, 'PROTOCOL')).toBe('v2.0');
    expect(slotCarriedFrom(list, 0, 'SAP')).toBeNull();
    expect(baselineUsers(list[0]).length).toBeGreaterThan(0);
    expect(baselineUsers(baselinesOf('STU-002')[0])).toHaveLength(0);
  });
  it('Event 侧标签：同一版本属于多个 Baseline 取最新', () => {
    expect(vLabelBl(S.asset('A1')!, 2)).toBe('v2.0, Baseline v3.0');
    expect(vLabelBl(S.asset('A2')!, 2)).toBe('v2.0, Baseline v2.0');
    expect(vLabelBl(S.asset('A4')!, 3)).toBe('v1.2');
  });
});

describe('Asset upload', () => {
  let originalDuty: typeof session.duty;
  beforeEach(() => {
    originalDuty = session.duty;
    setDuty('Study Admin');
  });
  afterEach(() => setDuty(originalDuty));

  it('enforces code-track Maintain grants again at submit', () => {
    const member = getDb().members.find((entry) => entry.studyId === 'STU-001' && entry.isAdmin)!;
    const packageMembers = [{ path: 'main.sas', size: 3, content: new Blob(['run']), hash: 'fixture' }];
    setDuty('Member');
    member.role = 'DEV';
    expect(uploadAsset(form({ code: 'TFL_QC_CODE', packageMembers }))).toMatchObject({ errors: { form: expect.stringContaining('permission') } });
    const result = uploadAsset(form({ code: 'TFL_PRODUCTION_CODE', packageMembers }));
    expect(result).toHaveProperty('versionNumber', 1);
    if (!('asset' in result)) throw new Error('DEV package was not registered');
    member.role = 'QC';
    expect(uploadAsset(form({ assetId: result.asset.id, code: 'TFL_PRODUCTION_CODE', version: '4.1', packageMembers }))).toHaveProperty('errors.form');
    expect(result.asset.versions).toHaveLength(1);
    expect(uploadAsset(form({ code: 'TFL_QC_CODE', packageMembers }))).toHaveProperty('versionNumber', 1);
  });

  const form = (o: Partial<Parameters<typeof uploadAsset>[0]>): Parameters<typeof uploadAsset>[0] => ({ sid: 'STU-001', assetId: null, code: 'SAP', name: 'x', meta: { 'SAP external version': '1' }, fileName: 'sap.pdf', reason: '', version: '4.0', ...o });
  it('registers a separate SAP when no target is supplied', () => {
    const result = uploadAsset(form({ version: '3.0' }));
    expect(result).toMatchObject({ asset: { name: 'x', code: 'SAP' }, versionNumber: 1 });
    expect(S.asset('A2')?.versions).toHaveLength(3);
  });

  it('appends to the explicit asset and preserves existing Event references', () => {
    const oldVersion = structuredClone(S.vOf(S.asset('A2')!, 3));
    const references = structuredClone(getDb().events.map((event) => event.refs.assets));
    expect(uploadAsset(form({ assetId: 'A2' }))).toMatchObject({ asset: { id: 'A2' }, versionNumber: 4 });
    expect(S.vOf(S.asset('A2')!, 3)).toEqual(oldVersion);
    expect(getDb().events.map((event) => event.refs.assets)).toEqual(references);
    expect(baselinesOf('STU-001')).toHaveLength(3);
  });

  it('suggests numeric successors and stores numeric segments without a prefix', () => {
    expect(suggestNextVersion([])).toBe('1.0');
    expect(suggestNextVersion(S.asset('A1')!.versions)).toBe('2.1');
    expect(suggestNextVersion(S.asset('A2')!.versions)).toBe('3.1');
    expect(uploadAsset(form({ version: '2.4.4' }))).toMatchObject({ asset: { versions: [{ label: '2.4.4' }] } });
    for (const version of ['v3.0', '3..0', '.3', '3.', '3．0', '３.０', '3. 0']) {
      expect(uploadAsset(form({ version }))).toHaveProperty('errors.version');
    }
    expect(uploadAsset(form({ assetId: 'A2', version: '3.0' }))).toMatchObject({ errors: { version: 'This version already exists.' } });
    expect(uploadAsset(form({ assetId: 'A2', version: ' 3.10 ' }))).toHaveProperty('versionNumber', 4);
    expect(S.asset('A2')!.versions[0].label).toBe('3.10');
    expect(suggestNextVersion(S.asset('A2')!.versions)).toBe('3.11');
  });

  it('stores Document role only for Protocol / SAP and keeps version dates, note and sources', () => {
    const sap = uploadAsset(form({ amendment: true, generatedOn: '2026-11-02', effectiveDate: '2026-11-20', sourceNote: ' Sponsor SAP ' }));
    if (!('asset' in sap)) throw new Error('SAP was not registered');
    expect(sap.asset.versions[0]).toMatchObject({ amendment: true, generatedOn: '2026-11-02', effectiveDate: '2026-11-20', sourceNote: 'Sponsor SAP' });
    const spec = uploadAsset(form({ code: 'SDTM_SPEC', meta: { 'Spec version': '1' }, amendment: true, sourceVersions: [{ assetId: 'A3', n: 2 }] }));
    expect(spec).toHaveProperty('errors.sourceVersions');
    const ok = uploadAsset(form({ code: 'ADAM_SPEC', meta: { 'Spec version': '1' }, amendment: true, sourceVersions: [{ assetId: 'A2', n: 3 }, { assetId: 'A5', n: 1 }] }));
    if (!('asset' in ok)) throw new Error('ADaM Spec was not registered');
    expect(ok.asset.versions[0].amendment).toBeUndefined();
    expect(ok.asset.versions[0].sourceVersions).toEqual([{ assetId: 'A2', n: 3 }, { assetId: 'A5', n: 1 }]);
  });

  it('rejects impossible calendar dates and keeps dates on content replacement', () => {
    expect(uploadAsset(form({ effectiveDate: '2026-02-30' }))).toMatchObject({ errors: { effectiveDate: 'Enter a valid effective date.' } });
    expect(uploadAsset(form({ generatedOn: '2026-13-01' }))).toHaveProperty('errors.generatedOn');
    const r = uploadAsset(form({ generatedOn: '2026-11-02', effectiveDate: '2026-11-20', fileContent: new Blob(['a']) }));
    if (!('asset' in r)) throw new Error('SAP was not registered');
    const original = r.asset.versions[0];
    replaceAssetContent('STU-001', r.asset.id, original, { fileName: 'sap2.pdf', fileContent: new Blob(['b']) });
    expect(r.asset.versions[0]).toMatchObject({ file: 'sap2.pdf', generatedOn: '2026-11-02', effectiveDate: '2026-11-20' });
  });

  it('offers Source versions by the PM source map, never for Protocol / SAP', () => {
    expect(sourceCandidates('STU-001', 'PROTOCOL', null)).toEqual([]);
    expect(sourceCandidates('STU-001', 'SAP', null)).toEqual([]);
    expect(sourceCandidates('STU-001', 'CRF', null)).toEqual([]);
    const adam = sourceCandidates('STU-001', 'ADAM_SPEC', 'A4').map(({ asset }) => asset.code);
    expect(new Set(adam)).toEqual(new Set(['SAP', 'SDTM_SPEC', 'TABLE_SHELL', 'TOC_TFL_DEFINITION']));
    // QC 代码包沿用 DEV 映射，且可引用同轨 DEV 包
    expect(sourceCandidates('STU-001', 'SDTM_QC_PROGRAM', null).map(({ asset }) => asset.id)).toEqual(expect.arrayContaining(['A5', 'A12']));
  });

  it('returns the original content for the exact version and rechecks Download permission', () => {
    const previousDuty = session.duty;
    try {
      setDuty('Study Admin');
      const asset = S.asset('A2')!;
      const content = new Blob(['New SAP version'], { type: 'text/plain' });
      const oldVersion = S.vOf(asset, 2)!;
      expect(uploadAsset(form({ assetId: asset.id, fileContent: content }))).toHaveProperty('versionNumber', 4);
      expect(assetDownloadFile(asset.id, 4)).toEqual({ name: 'sap.pdf', content });
      const downloaded = assetDownloadFile(asset.id, 2);
      expect(downloaded).toHaveProperty('name', oldVersion.file);
      expect('content' in downloaded && downloaded.content.size).toBe((oldVersion.fileContent as string).length);
      expect(assetDownloadFile(asset.id, 99)).toHaveProperty('error');

      const member = getDb().members.find((entry) => entry.studyId === asset.studyId && entry.isAdmin)!;
      member.role = 'QC';
      setDuty('Member');
      expect(assetDownloadFile(asset.id, 2)).toHaveProperty('error');
    } finally {
      setDuty(previousDuty);
    }
  });

  it('registers and appends code package versions without mixing tracks or accepting conflicting paths', () => {
    const members = [{ path: 'analysis/run.sas', size: 3, content: new Blob(['run']), hash: 'demo-digest' }];
    const result = uploadAsset(form({ code: 'TFL_QC_CODE', name: 'QC programs', version: '1.0', packageMembers: members }));
    expect(result).toHaveProperty('versionNumber', 1);
    if (!('asset' in result)) throw new Error('Package was not registered');
    expect(result.asset.versions[0].packageMembers).toEqual(members);
    expect(uploadAsset(form({ assetId: result.asset.id, code: 'TFL_PRODUCTION_CODE', packageMembers: members }))).toHaveProperty('errors.form');
    expect(uploadAsset(form({ assetId: result.asset.id, code: 'TFL_QC_CODE', packageMembers: [...members, ...members] }))).toHaveProperty('errors.file');
    expect(result.asset.versions).toHaveLength(1);
    expect(uploadAsset(form({ assetId: result.asset.id, code: 'TFL_QC_CODE', packageMembers: members }))).toHaveProperty('versionNumber', 2);
  });

  it('replaces content in place and rejects stale or Event-referenced versions', () => {
    const asset = S.asset('A2')!;
    const original = S.vOf(asset, 1)!;
    const content = { fileName: 'replacement.txt', fileContent: new Blob(['replacement']) };
    const initialCount = asset.versions.length;
    expect(replaceAssetContent(asset.studyId, asset.id, original, content)).toHaveProperty('versionNumber', 1);
    expect(asset.versions).toHaveLength(initialCount);
    expect(S.vOf(asset, 1)).toEqual({ ...original, file: content.fileName, fileContent: content.fileContent });
    expect(auditOf(asset.studyId)[0].action).toBe('Version content replaced');
    expect(replaceAssetContent(asset.studyId, asset.id, original, content)).toMatchObject({
      errors: { form: expect.stringContaining('has changed') },
    });
    const referenced = S.vOf(asset, 3)!;
    expect(replaceAssetContent(asset.studyId, asset.id, referenced, content)).toMatchObject({
      errors: { form: expect.stringContaining('Event references') },
    });
    expect(S.vOf(asset, 3)).toBe(referenced);
  });

  it('replaces complete package contents and rejects invalid replacements without writing', () => {
    const members = [{ path: 'main.sas', size: 3, content: new Blob(['run']), hash: 'fixture' }];
    const result = uploadAsset(form({ code: 'TFL_QC_CODE', packageMembers: members }));
    if (!('asset' in result)) throw new Error('QC package was not registered');
    const { asset } = result;
    const original = asset.versions[0];
    const replacement = [{ ...members[0], path: 'new/main.sas' }];
    expect(replaceAssetContent(asset.studyId, asset.id, original, {
      fileName: '', packageMembers: [...replacement, ...replacement],
    })).toHaveProperty('errors.file');
    expect(asset.versions[0]).toBe(original);
    expect(replaceAssetContent(asset.studyId, asset.id, original, {
      fileName: '', packageMembers: replacement,
    })).toHaveProperty('versionNumber', original.n);
    expect(asset.versions).toEqual([{ ...original, packageMembers: replacement }]);
  });

  it('retains archived references and prevents new use of the exact archived version', () => {
    const asset = S.asset('A2')!;
    const linked = S.assetUsers(asset, 3);
    expect(archiveAssetVersion(asset.studyId, asset.id, 3)).toHaveProperty('error');
    for (const event of linked) event.status = 'Archived';
    expect(archiveAssetVersion(asset.studyId, asset.id, 3)).toEqual({ ok: true });
    expect(S.assetUsers(asset, 3)).toEqual(linked);
    expect(defaultEventRefs(asset.studyId)[asset.id]).toBe(2);
    expect(createEvent({ sid: asset.studyId, name: 'New event', scope: '', goal: '', reason: 'Test', refs: { [asset.id]: 3 } }))
      .toHaveProperty('errors.form');
    expect(assetDownloadFile(asset.id, 3)).toHaveProperty('error');
    expect(auditOf(asset.studyId)[0].action).toBe('Version archived');
  });

  it('rejects duplicate labels, missing targets and mismatched asset types', () => {
    expect(uploadAsset(form({ assetId: 'A2', version: ' 3.0 ' }))).toMatchObject({ errors: { version: 'This version already exists.' } });
    for (const assetId of ['missing', 'A1', 'A11']) {
      expect(uploadAsset(form({ assetId }))).toHaveProperty('errors.form');
    }
  });
});


describe('Study Member', () => {
  const row = (key: number, userId: string, o: Partial<ReturnType<typeof emptyMemberRow>> = {}) => emptyMemberRow(key, { userId, validFrom: '2026-12-01T09:00', ...o });
  const errs = (r: { errors: Record<string, string> } | { ok: true }) => ('errors' in r ? r.errors : {}) as Record<string, string>;
  const mid = (sid: string, name: string) => membersOf(sid).find((m) => m.name === name)!;

  it('种子：STU-001 有 5 个 Active 成员，Study Admin 是当前用户并置顶；STU-002 为 3，STU-003 为 2', () => {
    expect(memberCount('STU-001')).toBe(5);
    expect(sortMembers(activeMembers('STU-001'))[0]).toMatchObject({ name: 'User Name', isAdmin: true });
    expect([memberCount('STU-002'), memberCount('STU-003')]).toEqual([3, 2]);
    expect(peopleOf('STU-001')).toEqual(expect.arrayContaining(['User Name', 'Li Wei', 'Chen Yu']));
  });

  it('添加成员：Reason、From、Until 校验；Until 可空；添加后计数与 peopleOf 更新', () => {
    expect(addMembers({ sid: 'STU-001', rows: [row(1, 'U-106')], reason: ' ' }).errors.reason).toBeTruthy();
    expect(addMembers({ sid: 'STU-001', rows: [row(1, 'U-106', { validFrom: '' })], reason: 'x' }).errors['m:1:from']).toBe('Enter a start time.');
    expect(addMembers({ sid: 'STU-001', rows: [row(1, 'U-106', { validUntil: '2026-11-30T09:00' })], reason: 'x' }).errors['m:1:to']).toMatch(/after start/);
    expect(memberCount('STU-001')).toBe(5);
    const r = addMembers({ sid: 'STU-001', rows: [row(1, 'U-106'), row(2, 'U-107', { validUntil: '2027-01-31T09:00' })], reason: 'Joining the analysis team' });
    expect(r.errors).toEqual({});
    expect(r.done).toEqual([1, 2]);
    expect(memberCount('STU-001')).toBe(7);
    expect(peopleOf('STU-001')).toEqual(expect.arrayContaining(['Zhang Hui', 'Liu Yang']));
    expect(toasts.at(-1)).toBe('Added 2 members');
  });

  it('唯一性：已是 Active 成员的行报 Already a member，其余照常添加且不弹 toast；批内重复被拒', () => {
    const r = addMembers({ sid: 'STU-001', rows: [row(1, 'U-102'), row(2, 'U-106')], reason: 'x' });
    expect(r.errors).toEqual({ 'm:1:user': 'Already a member.' });
    expect(r.done).toEqual([2]);
    expect(memberCount('STU-001')).toBe(6);
    expect(toasts).toEqual([]);
    expect(membersOf('STU-001').filter((m) => m.userId === 'U-102')).toHaveLength(1);
    expect(addMembers({ sid: 'STU-001', rows: [row(1, 'U-107'), row(2, 'U-107')], reason: 'x' }).errors['m:2:user']).toMatch(/Already added/);
  });

  it('REMOVED 的用户再次加入：恢复原记录并覆盖设置，不产生重复', () => {
    const chen = mid('STU-001', 'Chen Yu');
    // 交接后移除
    const impact = removalImpact('STU-001', 'Chen Yu');
    const r = removeMember({ sid: 'STU-001', memberId: chen.id, reason: 'Left the project', workflowOwners: Object.fromEntries(impact.workflows.map((x) => [wfKey(x.event.id, x.wf.id), 'Zhao Min'])), eventOwners: Object.fromEntries(impact.events.map((e) => [evKey(e.id), 'Zhao Min'])) });
    expect('ok' in r).toBe(true);
    const n = membersOf('STU-001').length;
    expect(chen.status).toBe('REMOVED');
    expect(addMembers({ sid: 'STU-001', rows: [row(1, 'U-103', { role: 'DM', attr: 'UNBLINDED', validUntil: '2027-06-30T09:00' })], reason: 'Returned' }).done).toEqual([1]);
    expect(membersOf('STU-001')).toHaveLength(n);
    expect(chen).toMatchObject({ status: 'ACTIVE', role: 'DM', attr: 'UNBLINDED', validFrom: '2026-12-01T09:00', validUntil: '2027-06-30T09:00' });
  });

  it('Study Admin 不能被移除', () => {
    const r = removeMember({ sid: 'STU-001', memberId: mid('STU-001', 'User Name').id, reason: 'x', workflowOwners: {}, eventOwners: {} });
    expect('errors' in r && r.errors.form).toMatch(/can’t be removed/);
    expect(mid('STU-001', 'User Name').status).toBe('ACTIVE');
  });

  it('移除有 Workflow 的成员必须先交接；交接后 Workflow 与 Event Owner 一并换人', () => {
    const li = mid('STU-001', 'Li Wei');
    const impact = removalImpact('STU-001', 'Li Wei');
    expect(impact.workflows.map((x) => x.event.id + '/' + x.wf.id)).toEqual(['EVT-001/WF-01', 'EVT-004/WF-01']);
    expect(impact.events.map((e) => e.id)).toEqual(['EVT-001']);
    const none = removeMember({ sid: 'STU-001', memberId: li.id, reason: 'Left the project', workflowOwners: {}, eventOwners: {} });
    expect('errors' in none && none.errors['wf:EVT-001:WF-01']).toBe('Select a new owner.');
    expect(li.status).toBe('ACTIVE');
    const self = removeMember({ sid: 'STU-001', memberId: li.id, reason: 'x', workflowOwners: { 'wf:EVT-001:WF-01': 'Li Wei', 'wf:EVT-004:WF-01': 'Chen Yu' }, eventOwners: { 'ev:EVT-001': 'Chen Yu' } });
    expect('errors' in self).toBe(true);
    const ok = removeMember({ sid: 'STU-001', memberId: li.id, reason: 'Left the project', workflowOwners: { 'wf:EVT-001:WF-01': 'Chen Yu', 'wf:EVT-004:WF-01': 'Zhao Min' }, eventOwners: { 'ev:EVT-001': 'Chen Yu' } });
    expect('ok' in ok).toBe(true);
    expect(li.status).toBe('REMOVED');
    expect([S.event('EVT-001')!.owner, S.event('EVT-001')!.wfs[0].owner, S.event('EVT-004')!.wfs[0].owner]).toEqual(['Chen Yu', 'Chen Yu', 'Zhao Min']);
    expect(toasts.at(-1)).toBe('Removed Li Wei');
    expect(memberCount('STU-001')).toBe(4);
  });

  it('移除没有 Workflow 的成员：只需要 Reason', () => {
    const wf = mid('STU-001', 'Wang Fang');
    expect(removalImpact('STU-001', 'Wang Fang')).toEqual({ events: [], workflows: [] });
    expect('errors' in removeMember({ sid: 'STU-001', memberId: wf.id, reason: '', workflowOwners: {}, eventOwners: {} })).toBe(true);
    expect('ok' in removeMember({ sid: 'STU-001', memberId: wf.id, reason: 'Contract ended', workflowOwners: {}, eventOwners: {} })).toBe(true);
    expect(wf.status).toBe('REMOVED');
  });

  it('盲态校验：Blinded 的 Study 里属性不能是 Unspecified；Unblinded 不能改回 Blinded', () => {
    expect(validateMemberRow({ userId: 'U-106', role: 'VIEW', attr: 'UNSET', validFrom: '2026-12-01T09:00', validUntil: '' }, { studyBlinded: true }).attr).toBe('Select Blinded or Unblinded.');
    expect(validateMemberRow({ userId: 'U-106', role: 'VIEW', attr: 'UNSET', validFrom: '2026-12-01T09:00', validUntil: '' }, { studyBlinded: false }).attr).toBeUndefined();
    expect(addMembers({ sid: 'STU-002', rows: [row(1, 'U-106')], reason: 'x' }).errors['m:1:attr']).toBe('Select Blinded or Unblinded.');
    expect(addMembers({ sid: 'STU-002', rows: [row(1, 'U-106', { attr: 'BLINDED' })], reason: 'x' }).done).toEqual([1]);
    const li = mid('STU-001', 'Li Wei');
    expect(li.attr).toBe('UNBLINDED');
    const bad = changeBlinding({ sid: 'STU-001', memberId: li.id, attr: 'BLINDED', reason: 'x' });
    expect('errors' in bad && bad.errors.attr).toMatch(/back to Blinded/);
    expect(errs(changeBlinding({ sid: 'STU-001', memberId: li.id, attr: 'UNSET', reason: 'x' })).attr).toMatch(/back to Unspecified/);
    expect(li.attr).toBe('UNBLINDED');
  });

  it('Edit 只改 Role 与有效期，不改盲态属性', () => {
    const li = mid('STU-001', 'Li Wei');
    const r = updateMember({ sid: 'STU-001', memberId: li.id, row: row(1, li.userId, { role: 'STAT', attr: 'BLINDED', validFrom: li.validFrom }), reason: 'Role change' });
    expect('ok' in r).toBe(true);
    expect([li.role, li.attr]).toEqual(['STAT', 'UNBLINDED']);
    // Blinded 的 Study 里历史 Unspecified 成员也能改 Role
    const wf = mid('STU-002', 'Chen Yu'); wf.attr = 'UNSET';
    setDuty('System Owner');
    expect('ok' in updateMember({ sid: 'STU-002', memberId: wf.id, row: row(1, wf.userId, { role: 'DM', validFrom: wf.validFrom }), reason: 'x' })).toBe(true);
  });

  it('改盲态：Reason 必填；原值被拒；Blinded 的 Study 不可设 Unspecified；非盲 Study 可自由设置', () => {
    const li = mid('STU-002', 'Li Wei');
    expect(li.attr).toBe('BLINDED');
    expect(errs(changeBlinding({ sid: 'STU-002', memberId: li.id, attr: 'UNSET', reason: 'x' }))).toMatchObject({ attr: 'Select Blinded or Unblinded.' });
    expect(errs(changeBlinding({ sid: 'STU-002', memberId: li.id, attr: 'BLINDED', reason: 'x' }))).toMatchObject({ attr: 'Choose a different value.' });
    expect(errs(changeBlinding({ sid: 'STU-002', memberId: li.id, attr: 'UNBLINDED', reason: ' ' })).reason).toBeTruthy();
    expect(li.attr).toBe('BLINDED');
    expect('ok' in changeBlinding({ sid: 'STU-002', memberId: li.id, attr: 'UNBLINDED', reason: 'Unblinding approved' })).toBe(true);
    expect(li.attr).toBe('UNBLINDED');
    expect(toasts.at(-1)).toBe('Blinding status of Li Wei changed to Unblinded');
    const chen = mid('STU-001', 'Chen Yu');
    expect('ok' in changeBlinding({ sid: 'STU-001', memberId: chen.id, attr: 'BLINDED', reason: 'x' })).toBe(true);
    // 设过属性后不能回到 Unspecified；Blinded 可以升为 Unblinded，Unblinded 之后不能再回头（堵住 Unblinded、Unspecified、Blinded 的绕路）
    expect(errs(changeBlinding({ sid: 'STU-001', memberId: chen.id, attr: 'UNSET', reason: 'x' })).attr).toMatch(/back to Unspecified/);
    expect('ok' in changeBlinding({ sid: 'STU-001', memberId: chen.id, attr: 'UNBLINDED', reason: 'x' })).toBe(true);
    expect(errs(changeBlinding({ sid: 'STU-001', memberId: chen.id, attr: 'BLINDED', reason: 'x' })).attr).toMatch(/back to Blinded/);
  });

  it('新点位对四种职责：改盲 SO/SA 开，移交仅 SA 开（且仅在自己担任 Admin 的 Study）', () => {
    const study = S.study('STU-001')!;
    const res = (p: Parameters<typeof can>[0]) => DUTIES.map((d) => can(p, { study }, d));
    expect(res('study.member_blinding.manage')).toEqual([true, true, false, false]);
    expect(res('study.owner.transfer')).toEqual([false, true, false, false]);
    expect(can('study.owner.transfer', { study: S.study('STU-002')! }, 'Study Admin')).toBe(false);
  });

  it('Add members：没有改盲点位时属性固定为 Unspecified；Blinded 的 Study 需要两个点位', () => {
    expect(canAddMembers('STU-001')).toBe(true);
    const r = addMembers({ sid: 'STU-001', rows: [row(1, 'U-106', { attr: 'UNBLINDED' })], reason: 'x' });
    expect(r.done).toEqual([1]);
    expect(mid('STU-001', 'Zhang Hui').attr).toBe('UNBLINDED');
    const st = S.study('STU-001')!; st.blinding = 'Blinded';
    setDuty('Event Owner');
    expect(canAddMembers('STU-001')).toBe(false);
    setDuty('Study Admin');
    expect(canAddMembers('STU-001')).toBe(true);
  });

  it('移交 Study Admin：Admin 唯一，Study.admin 同步，原 Admin 保留成员身份；移交后当前用户失去管理入口', () => {
    expect(errs(transferStudyAdmin({ sid: 'STU-001', toMemberId: '', reason: 'x' })).to).toBeTruthy();
    const li = mid('STU-001', 'Li Wei'), me = mid('STU-001', 'User Name');
    expect(errs(transferStudyAdmin({ sid: 'STU-001', toMemberId: li.id, reason: '' })).reason).toBeTruthy();
    expect(errs(transferStudyAdmin({ sid: 'STU-001', toMemberId: me.id, reason: 'x' })).to).toBeTruthy();
    const eo = S.event('EVT-001')!.owner;
    expect('ok' in transferStudyAdmin({ sid: 'STU-001', toMemberId: li.id, reason: 'Handover' })).toBe(true);
    expect(membersOf('STU-001').filter((m) => m.isAdmin).map((m) => m.name)).toEqual(['Li Wei']);
    expect(S.study('STU-001')!.admin).toBe('Li Wei');
    expect(me).toMatchObject({ status: 'ACTIVE', role: 'STAT', attr: 'UNSET', isAdmin: false });
    expect(S.event('EVT-001')!.owner).toBe(eo);
    expect(toasts.at(-1)).toBe('Study Admin transferred to Li Wei');
    expect(can('study.member.manage', { study: S.study('STU-001')! })).toBe(false);
    expect(addMembers({ sid: 'STU-001', rows: [row(1, 'U-106')], reason: 'x' }).errors.form).toMatch(/permission/);
  });

  it('只有 Admin 一个 Active 成员时没有可选的新 Admin', () => {
    membersOf('STU-003').filter((m) => !m.isAdmin).forEach((m) => { m.status = 'REMOVED'; });
    expect(activeMembers('STU-003').filter((m) => !m.isAdmin)).toHaveLength(0);
    setDuty('Study Admin'); getDb().me.name = 'Wang Fang'; S.study('STU-003')!.lifecycle = 'ACTIVE';
    expect(errs(transferStudyAdmin({ sid: 'STU-003', toMemberId: mid('STU-003', 'Li Wei').id, reason: 'x' })).to).toBeTruthy();
    S.study('STU-003')!.lifecycle = 'ARCHIVED';
    expect(errs(transferStudyAdmin({ sid: 'STU-003', toMemberId: mid('STU-003', 'Li Wei').id, reason: 'x' })).form).toMatch(/permission/);
  });

  it('权限：Event Owner 与 Member 职责不能添加、编辑、移除', () => {
    setDuty('Event Owner');
    expect(addMembers({ sid: 'STU-001', rows: [row(1, 'U-106')], reason: 'x' }).errors.form).toMatch(/permission/);
    setDuty('Member');
    expect('errors' in removeMember({ sid: 'STU-001', memberId: mid('STU-001', 'Wang Fang').id, reason: 'x', workflowOwners: {}, eventOwners: {} })).toBe(true);
    expect(mid('STU-001', 'Wang Fang').status).toBe('ACTIVE');
    setDuty('Study Admin');
    expect(memberOf('STU-001', 'U-105')).toBeTruthy();
  });
});

describe('Dataset：版本号、Cut / Spec、Event 选数据', () => {
  const form = { sid: 'STU-001', dsId: null, name: 'ADSL', cat: 'ADaM', mode: 'Dummy', version: '2.0', cut: 'C03', spec: 'STU-001 ADaM Spec v1.2', fileName: 'adsl.csv', reason: '' };
  it('版本号必填，仅接受数字段，同一数据集内唯一', () => {
    expect(uploadDataset({ ...form, version: ' ' })).toEqual({ errors: { version: 'Enter a version.' } });
    expect(uploadDataset({ ...form, version: 'V1.2' })).toHaveProperty('errors.version');
    expect(uploadDataset({ ...form, version: '1.2' })).toEqual({ errors: { version: 'This version already exists.' } });
    const r = uploadDataset(form);
    expect('ds' in r && S.latest(r.ds).label).toBe('2.0');
    expect(toasts.at(-1)).toBe('Uploaded ADSL 2.0.');
  });
  it('Cut 与 Spec 存入 meta，RawData 不存 Spec', () => {
    const r = uploadDataset(form);
    expect('ds' in r && cutOf(S.latest(r.ds))).toBe('C03');
    expect('ds' in r && specOf(S.latest(r.ds))).toBe('STU-001 ADaM Spec v1.2');
    const raw = uploadDataset({ ...form, name: 'RAW1', cat: 'RawData', version: '1' });
    expect('ds' in raw && specOf(S.latest(raw.ds))).toBe('');
  });
  it('Spec 候选集由 Data type 决定，类型与 Spec 不匹配时不保存', () => {
    expect(specOptionsFor('STU-001', 'SDTM')).toEqual(['STU-001 SDTM Spec v1.0']);
    expect(specOptionsFor('STU-001', 'ADaM')).toEqual(['STU-001 ADaM Spec v1.2', 'STU-001 ADaM Spec v1.1', 'STU-001 ADaM Spec v1.0']);
    expect(specOptionsFor('STU-001', 'RawData')).toEqual([]); // 目录里还没有 Raw Data Spec
    getDb().assets.push({ id: 'A90', studyId: 'STU-001', name: 'STU-001 Raw Data Spec', code: 'RAW_DATA_SPEC', tl: 'Raw Data Spec', icon: 'doc', versions: [{ n: 1, label: 'v1.0', by: 'Li Wei', date: 'Oct 1', note: '' }] });
    expect(specOptionsFor('STU-001', 'RawData')).toEqual(['STU-001 Raw Data Spec v1.0']);
    const r = uploadDataset({ ...form, name: 'DM2', cat: 'SDTM', version: '1.0', spec: 'STU-001 ADaM Spec v1.2' });
    expect('ds' in r && specOf(S.latest(r.ds))).toBe('');
  });
  it('种子 Spec 都指向真实存在的 Asset 版本', () => {
    const all = ['SDTM', 'ADaM'].flatMap((c) => specOptionsFor('STU-001', c));
    S.datasetsOf('STU-001').forEach((d) => d.versions.forEach((v) => { if (specOf(v)) expect(all).toContain(specOf(v)); }));
  });
  it('保存固定只影响当前 Mode，全部取消时 toast 为 Cleared', () => {
    const e = evt('EVT-001'), prodBefore = { ...e.refs.datasets };
    e.refs.datasets.D11 = { v: 1, use: 'Generate Code' };
    expect(savePinnedDatasets(e.id, 'dummy', { D1: 3 })).toBe(1);
    expect(Object.keys(e.refs.datasets).sort()).toEqual(['D1', 'D11']);
    expect(e.refs.datasets.D1.v).toBe(3);
    expect(savePinnedDatasets(e.id, 'dummy', {})).toBe(0);
    expect(Object.keys(e.refs.datasets)).toEqual(['D11']);
    expect(toasts.at(-1)).toBe('Cleared pinned datasets');
    expect(prodBefore.D3).toBeTruthy();
  });
});

describe('Study 审计', () => {
  const mid = (sid: string, name: string) => membersOf(sid).find((m) => m.name === name)!;
  const head = () => getDb().audit[0];
  const count = () => getDb().audit.length;
  const row = (key: number, userId: string, o: Partial<ReturnType<typeof emptyMemberRow>> = {}) => emptyMemberRow(key, { userId, validFrom: '2026-12-01T09:00', ...o });

  it('种子：STU-003 有 Study archived，STU-002 有 Blinding enabled，都带 Reason；每个种子 Study 3 到 6 条', () => {
    expect(auditOf('STU-003').find((a) => a.action === 'Study archived')).toMatchObject({ changes: 'Active → Archived', reason: expect.any(String) });
    expect(auditOf('STU-002').find((a) => a.action === 'Blinding enabled')).toMatchObject({ changes: 'Unblinded → Blinded', reason: expect.any(String) });
    ['STU-001', 'STU-002', 'STU-003'].forEach((sid) => { const n = auditOf(sid).length; expect(n >= 3 && n <= 6).toBe(true); });
    const t = auditOf('STU-001').map((a) => a.time);
    expect([...t].sort().reverse()).toEqual(t);
  });

  it('修改资料：逐字段写 旧 → 新，说明只写字段名；校验失败不写', async () => {
    const { updateStudyDetails } = await import('./study');
    const n = count();
    updateStudyDetails('STU-001', { name: 'NSCLC Phase III Trial', desc: 'Long text', ta: 'Oncology', phase: 'Phase II', reason: '' });
    expect(count()).toBe(n);
    updateStudyDetails('STU-001', { name: 'NSCLC Phase III Trial', desc: 'Long text', ta: 'Oncology', phase: 'Phase II', reason: 'Protocol amendment' });
    expect(count()).toBe(n + 1);
    expect(head()).toMatchObject({ studyId: 'STU-001', actor: getDb().me.name, action: 'Study details updated', changes: 'Description; Phase: Phase III → Phase II', reason: 'Protocol amendment' });
    expect(head().time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });

  it('新建 Study：写 Study created，Changes 为 Study ID', async () => {
    const { createStudy, emptyStudyForm } = await import('./study');
    setDuty('System Owner');
    const n = count();
    createStudy({ ...emptyStudyForm(), id: '' , name: 'x' });
    expect(count()).toBe(n);
    createStudy({ ...emptyStudyForm(), id: 'ABC-002', name: 'Demo Study' });
    expect(head()).toMatchObject({ studyId: 'ABC-002', action: 'Study created', changes: 'ABC-002', reason: null });
  });

  it('成员：添加一次一条、编辑、改盲态、移交 Admin；失败都不写', () => {
    setDuty('Study Admin');
    const n = count();
    addMembers({ sid: 'STU-001', rows: [row(1, 'U-106')], reason: ' ' });
    expect(count()).toBe(n);
    addMembers({ sid: 'STU-001', rows: [row(1, 'U-106', { role: 'DEV' }), row(2, 'U-107', { role: 'QC' })], reason: 'Joining' });
    expect(count()).toBe(n + 1);
    expect(head()).toMatchObject({ action: 'Member added', changes: 'Zhang Hui (DEV), Liu Yang (QC)', reason: 'Joining' });

    const li = mid('STU-001', 'Li Wei');
    updateMember({ sid: 'STU-001', memberId: li.id, row: { ...row(0, li.userId), role: 'STAT', validFrom: li.validFrom, validUntil: li.validUntil ?? '' }, reason: '' });
    expect(count()).toBe(n + 1);
    updateMember({ sid: 'STU-001', memberId: li.id, row: { ...row(0, li.userId), role: 'STAT', validFrom: li.validFrom, validUntil: li.validUntil ?? '' }, reason: 'New duty' });
    expect(head()).toMatchObject({ action: 'Member updated', changes: 'Li Wei: Role DEV → STAT' });

    const chen = mid('STU-001', 'Chen Yu');
    changeBlinding({ sid: 'STU-001', memberId: chen.id, attr: 'UNSET', reason: 'x' });
    expect(count()).toBe(n + 2);
    changeBlinding({ sid: 'STU-001', memberId: chen.id, attr: 'BLINDED', reason: 'Stays blinded' });
    expect(head()).toMatchObject({ action: 'Blinding status changed', changes: 'Chen Yu: Unspecified → Blinded', reason: 'Stays blinded' });

    transferStudyAdmin({ sid: 'STU-001', toMemberId: chen.id, reason: '' });
    expect(count()).toBe(n + 3);
    transferStudyAdmin({ sid: 'STU-001', toMemberId: chen.id, reason: 'Handover' });
    expect(head()).toMatchObject({ action: 'Study Admin transferred', changes: 'User Name → Chen Yu' });
    expect(count()).toBe(n + 4);
  });

  it('移除成员：有交接时写交接条数；校验失败不写', () => {
    const li = mid('STU-001', 'Li Wei'), n = count();
    removeMember({ sid: 'STU-001', memberId: li.id, reason: 'x', workflowOwners: {}, eventOwners: {} });
    expect(count()).toBe(n);
    removeMember({ sid: 'STU-001', memberId: li.id, reason: 'Left the project', workflowOwners: { 'wf:EVT-001:WF-01': 'Chen Yu', 'wf:EVT-004:WF-01': 'Zhao Min' }, eventOwners: { 'ev:EVT-001': 'Chen Yu' } });
    expect(head()).toMatchObject({ action: 'Member removed', changes: 'Li Wei, handed over 3 items', reason: 'Left the project' });
    const wf = mid('STU-001', 'Wang Fang');
    removeMember({ sid: 'STU-001', memberId: wf.id, reason: 'Done', workflowOwners: {}, eventOwners: {} });
    expect(head().changes).toBe('Wang Fang');
  });

  it('Event Owner 交接、上传版本各写一条；上传校验失败不写', async () => {
    const { transferEventOwner } = await import('./study');
    transferEventOwner('EVT-001', 'Chen Yu');
    expect(head()).toMatchObject({ studyId: 'STU-001', action: 'Event Owner changed', changes: S.event('EVT-001')!.name + ': Li Wei → Chen Yu' });
    const n = count();
    const f = { sid: 'STU-001', dsId: null, name: 'ADSL', cat: 'ADaM', mode: 'PROD', version: '', cut: '', spec: '', fileName: 'adsl.xpt', reason: '' };
    uploadDataset(f);
    expect(count()).toBe(n);
    uploadDataset({ ...f, version: '9.0', reason: 'Data cut 3' });
    expect(head()).toMatchObject({ action: 'Version registered', changes: 'ADSL 9.0', reason: 'Data cut 3' });
  });

  it('记录只增：已有记录在后续操作后保持原样，顺序不变', () => {
    const before = getDb().audit.map((a) => ({ ...a }));
    addMembers({ sid: 'STU-001', rows: [row(1, 'U-106')], reason: 'Joining' });
    expect(getDb().audit.slice(1)).toEqual(before);
  });
});

describe('Study Archive、Restore 与归档只读规则（交接单 13）', () => {
  beforeEach(() => {
    resetDb();
    setDuty('Study Admin');
  });

  it('archiveCheck 依赖检查口径：非 Archived 的 Event 中 running/review 节点判定', async () => {
    const { archiveCheck } = await import('./study');
    // STU-001: 调整后 EVT-001/002/004 均无 running / review 节点 -> PASS
    const chk1 = archiveCheck('STU-001');
    expect(chk1.status).toBe('PASS');
    expect(chk1.items.find((i) => i.key === 'runs')?.count).toBe(0);
    expect(chk1.items.find((i) => i.key === 'reviews')?.count).toBe(0);
    expect(chk1.items.find((i) => i.key === 'operations')?.count).toBe(0);

    // STU-002: EVT-003（TOC）与 EVT-005（Shell）各有 1 个 review 节点 -> BLOCK
    const chk2 = archiveCheck('STU-002');
    expect(chk2.status).toBe('BLOCK');
    const revItem = chk2.items.find((i) => i.key === 'reviews');
    expect(revItem?.count).toBe(2);
    expect(revItem?.sources).toMatchObject([{ eventId: 'EVT-003', count: 1 }, { eventId: 'EVT-005', count: 1 }]);

    // 动态增加 running 节点
    const e = S.event('EVT-001')!;
    e.flow.st.prodResult = 'running';
    const chk1Blocked = archiveCheck('STU-001');
    expect(chk1Blocked.status).toBe('BLOCK');
    expect(chk1Blocked.items.find((i) => i.key === 'runs')?.count).toBe(1);
    expect(chk1Blocked.items.find((i) => i.key === 'runs')?.sources).toMatchObject([{ eventId: 'EVT-001', count: 1 }]);

    // 如果 Event 已被 Archived，则不计入
    e.status = 'Archived';
    expect(archiveCheck('STU-001').status).toBe('PASS');
  });

  it('提交时返回新增阻断项及各 Event 的计数，不变更 Study 或审计', async () => {
    const { archiveCheck, archiveStudy } = await import('./study');
    const sid = 'STU-001';
    const before = structuredClone(getDb().audit);
    expect(archiveCheck(sid).status).toBe('PASS');
    evt('EVT-001').flow.st.prodResult = 'running';
    evt('EVT-002').flow.st.toc = 'running';

    expect(archiveStudy(sid, 'Study closeout')).toMatchObject({
      check: { status: 'BLOCK', items: [
        { key: 'runs', count: 2, sources: [{ eventId: 'EVT-001', count: 1 }, { eventId: 'EVT-002', count: 1 }] },
        { key: 'reviews', count: 0 },
        { key: 'operations', count: 0 },
      ] },
    });
    expect(S.study(sid)?.lifecycle).toBe('ACTIVE');
    expect(getDb().audit).toEqual(before);
  });

  it('拒绝归档前打开的 Study 层写表单，不修改数据、审计或成功提示', async () => {
    const { archiveStudy, createEvent, transferEventOwner, updateStudyDetails } = await import('./study');
    const sid = 'STU-001';
    const reason = 'Old form submission';
    const details = { name: 'Edited study', desc: '', ta: 'Oncology', phase: 'Phase III', reason };
    const event = { sid, name: 'New event', goal: '', scope: '', reason, refs: {} };
    const asset = { sid, assetId: null, code: 'SAP', name: 'SAP', meta: {}, fileName: 'sap.pdf', reason, version: 'v99' };
    const dataset = { sid, dsId: null, name: 'ADSL', cat: 'ADaM', mode: 'Dummy', version: 'v99', cut: '', spec: '', fileName: 'adsl.csv', reason };

    expect(archiveStudy(sid, 'Study closeout')).toEqual({ ok: true });
    const before = structuredClone(getDb());
    const beforeToasts = [...toasts];
    for (const result of [updateStudyDetails(sid, details), createEvent(event), uploadAsset(asset), uploadDataset(dataset)]) {
      expect(result).toMatchObject({ errors: { form: expect.stringContaining('read-only') } });
    }
    transferEventOwner('EVT-001', 'Chen Yu');
    expect(getDb()).toEqual(before);
    expect(toasts).toEqual(beforeToasts);
  });

  it('状态守卫与权限：ACTIVE 才能 Archive，ARCHIVED 才能 Restore；非 ACTIVE 时 Study 级点位一律为 false', async () => {
    const { can, isWritable, setDuty } = await import('./role');
    const s1 = S.study('STU-001')!;
    const s3 = S.study('STU-003')!; // 种子中 STU-003 为 ARCHIVED

    expect(isWritable('STU-001')).toBe(true);
    expect(isWritable('STU-003')).toBe(false);

    // Study Admin 在 STU-001 上生效
    setDuty('Study Admin');
    expect(can('study.archive', { study: s1 })).toBe(true);
    expect(can('study.restore', { study: s1 })).toBe(false);
    expect(can('study.metadata.update', { study: s1 })).toBe(true);
    expect(can('study.member.manage', { study: s1 })).toBe(true);

    // STU-003 为 ARCHIVED：Study 点位一律 false，只有 restore 为 true（需有权限）
    // 演示 Restore STU-003 用 System Owner（因为 STU-003 admin 不是 User Name）
    setDuty('System Owner');
    expect(can('study.archive', { study: s3 })).toBe(false);
    expect(can('study.restore', { study: s3 })).toBe(true);
    expect(can('study.metadata.update', { study: s3 })).toBe(false);
    expect(can('study.member.manage', { study: s3 })).toBe(false);
    expect(can('event.create', { study: s3 })).toBe(false);

    // 租户级点位不受 study 状态影响
    expect(can('study.create')).toBe(true);

    // Member 角色两者均不可
    setDuty('Member');
    expect(can('study.archive', { study: s1 })).toBe(false);
    expect(can('study.restore', { study: s3 })).toBe(false);
  });

  it('archiveStudy 与 restoreStudy 完整流及审计：校验 reason、状态守卫、不改 blinding', async () => {
    const { archiveStudy, restoreStudy } = await import('./study');
    const { setDuty } = await import('./role');

    setDuty('Study Admin');
    const s1 = S.study('STU-001')!;
    const prevBlinding = s1.blinding;

    // Reason 必填 1-1000 字符
    expect(archiveStudy('STU-001', '')).toEqual({ errors: { reason: 'Reason for change is required (1–1000 characters).' } });
    expect(archiveStudy('STU-001', 'a'.repeat(1001))).toEqual({ errors: { reason: 'Use 1000 characters or fewer.' } });

    // 归档成功
    const res = archiveStudy('STU-001', 'End of study trial analysis');
    expect(res).toEqual({ ok: true });
    expect(s1.lifecycle).toBe('ARCHIVED');
    const audit1 = getDb().audit[0];
    expect(audit1).toMatchObject({
      studyId: 'STU-001',
      action: 'Study archived',
      changes: 'Active → Archived',
      reason: 'End of study trial analysis',
    });

    // 再次归档报错（非 ACTIVE）
    expect(archiveStudy('STU-001', 'Again')).toEqual({ errors: { form: 'Only active studies can be archived.' } });

    // Restore STU-001
    expect(restoreStudy('STU-001', '')).toEqual({ errors: { reason: 'Reason for change is required (1–1000 characters).' } });
    const res2 = restoreStudy('STU-001', 'Reopening for supplemental review');
    expect(res2).toEqual({ ok: true });
    expect(s1.lifecycle).toBe('ACTIVE');
    expect(s1.blinding).toBe(prevBlinding); // blinding 不变
    const audit2 = getDb().audit[0];
    expect(audit2).toMatchObject({
      studyId: 'STU-001',
      action: 'Study restored',
      changes: 'Archived → Active',
      reason: 'Reopening for supplemental review',
    });

    // 再次恢复报错（非 ARCHIVED）
    expect(restoreStudy('STU-001', 'Again')).toEqual({ errors: { form: 'Only archived studies can be restored.' } });
  });
});


describe('Study Blinding management (handoff 14)', () => {
  beforeEach(() => { resetDb(); setDuty('Study Admin'); });

  it('两态种子、权限与归档守卫', async () => {
    const s = S.study('STU-001')!;
    expect(s.blinding).toBe('Unblinded');
    expect(S.study('STU-003')!.blinding).toBe('Unblinded');
    expect(getDb().datasets.find((d) => d.id === 'D13')).toMatchObject({ studyId: 'STU-002', space: 'prod' });
    expect(can('study.blinding.manage', { study: s })).toBe(true);
    for (const duty of ['System Owner', 'Event Owner', 'Member'] as const) {
      setDuty(duty); expect(can('study.blinding.manage', { study: s })).toBe(false);
    }
    setDuty('Study Admin'); s.lifecycle = 'ARCHIVED';
    expect(can('study.blinding.manage', { study: s })).toBe(false);
    const { enableBlinding } = await import('./blinding');
    expect('errors' in enableBlinding(s.id, 'Reason')).toBe(true);
  });

  it('启用前置、原因、保护记录、审计、揭盲与再次启用', async () => {
    const { enableBlinding, unblindStudy, protectionsOf, unspecifiedMembers } = await import('./blinding');
    const s = S.study('STU-001')!;
    const before = activeMembers(s.id).map((m) => [m.id, m.attr]);
    expect(unspecifiedMembers(s.id).length).toBeGreaterThan(0);
    expect('errors' in enableBlinding(s.id, 'Reason')).toBe(true);
    activeMembers(s.id).forEach((m) => { if (m.attr === 'UNSET') m.attr = 'BLINDED'; });
    const setAttrs = activeMembers(s.id).map((m) => [m.id, m.attr]);
    expect('errors' in enableBlinding(s.id, '')).toBe(true);
    expect('errors' in enableBlinding(s.id, 'x'.repeat(1001))).toBe(true);
    expect(enableBlinding(s.id, 'Interim analysis')).toEqual({ ok: true });
    expect(s.blinding).toBe('Blinded');
    expect(activeMembers(s.id).map((m) => [m.id, m.attr])).toEqual(setAttrs);
    expect(protectionsOf(s.id).map((p) => p.datasetId).sort()).toEqual(getDb().datasets.filter((d) => d.studyId === s.id && d.space === 'prod').map((d) => d.id).sort());
    expect(protectionsOf(s.id).every((p) => p.future && p.versions.length)).toBe(true);
    expect(auditOf(s.id)[0]).toMatchObject({ action: 'Blinding enabled', changes: 'Unblinded → Blinded', reason: 'Interim analysis' });
    expect('errors' in enableBlinding(s.id, 'Again')).toBe(true);
    expect(unblindStudy(s.id, 'Analysis complete')).toEqual({ ok: true });
    expect(s.blinding).toBe('Unblinded');
    expect(activeMembers(s.id).map((m) => [m.id, m.attr])).toEqual(setAttrs);
    expect(protectionsOf(s.id)).toHaveLength(getDb().datasets.filter((d) => d.studyId === s.id && d.space === 'prod').length);
    expect(auditOf(s.id)[0]).toMatchObject({ action: 'Study unblinded', changes: 'Blinded → Unblinded', reason: 'Analysis complete' });
    expect(enableBlinding(s.id, 'Re-enable')).toEqual({ ok: true });
    expect(protectionsOf(s.id)).toHaveLength(getDb().datasets.filter((d) => d.studyId === s.id && d.space === 'prod').length);
    expect(before).not.toEqual(setAttrs);
  });
});
