import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from '../../App';
import { setDuty } from '../../store/role';
import { resetDb } from '../../store/store';
import { closeModal } from '../../store/ui';

it('mirrors the PM upload form: Document type for Raw Data Spec, Artifact to version for existing artifacts', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);

  // Raw Data Spec：单个 Upload File 按钮，表单内选 Document type
  fireEvent.click(screen.getByRole('button', { name: 'Raw Data Spec' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upload File' }));
  expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  let modal = screen.getByRole('dialog', { name: 'Upload File' });
  expect(within(modal).getByRole('textbox', { name: 'Artifact Type' })).toHaveValue('Raw Data Spec');
  expect(within(modal).getByText('Document type')).toBeVisible();
  fireEvent.click(within(modal).getByRole('button', { name: 'Cancel' }));

  // Protocol：有既有 Artifact 时出现 Artifact to version；无 Name / Reason / 类型专属字段
  fireEvent.click(screen.getByRole('button', { name: 'Protocol' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upload File' }));
  modal = screen.getByRole('dialog', { name: 'Upload File' });
  expect(within(modal).getByRole('textbox', { name: 'Artifact Type' })).toHaveValue('Protocol');
  expect(within(modal).getByText('Artifact to version')).toBeVisible();
  expect(within(modal).getByText('Register a new artifact')).toBeVisible();
  for (const gone of ['Name', 'Reason', 'Protocol number', 'Amendment type']) {
    expect(within(modal).queryByText(gone, { exact: true })).not.toBeInTheDocument();
  }
});

it('versions an existing artifact from the Artifact to version field', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upload File' }));
  const modal = screen.getByRole('dialog', { name: 'Upload File' });
  fireEvent.mouseDown(within(modal).getByRole('combobox', { name: 'Artifact to version' }));
  fireEvent.mouseDown(screen.getByRole('option', { name: /STU-001-SAP-v3.0-sample.txt/ }));
  expect(within(modal).getByRole('textbox', { name: 'Version' })).toHaveValue('3.1');
  fireEvent.change(within(modal).getByTestId('wiz-upload-input'), { target: { files: [new File(['sap'], 'sap-v3.1.pdf')] } });
  fireEvent.click(within(modal).getByRole('button', { name: 'Upload File' }));
  expect(screen.getAllByRole('row', { name: /sap-v3.1.pdf/ })).toHaveLength(1);
  expect(screen.getAllByRole('row').filter((row) => /STU-001-SAP|sap-v3.1/.test(row.textContent ?? ''))).toHaveLength(4);
});

it('shows Code track and Package input on the Upload Package form', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SDTM-QC' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Upload Package' })[0]);
  const modal = screen.getByRole('dialog', { name: 'Upload Package' });
  expect(within(modal).getByRole('textbox', { name: 'Code track' })).toHaveValue('QC');
  expect(within(modal).getByRole('radiogroup', { name: 'Package input' })).toBeVisible();
  expect(within(modal).getByRole('button', { name: 'Choose folder' })).toBeVisible();
  fireEvent.click(within(modal).getByRole('radio', { name: 'ZIP file' }));
  expect(within(modal).getByRole('button', { name: 'Choose ZIP file' })).toBeVisible();
  expect(within(modal).queryByRole('button', { name: 'Choose folder' })).not.toBeInTheDocument();
  expect(within(modal).getByRole('textbox', { name: 'Artifact Type' })).toHaveValue('SDTM Code Package (QC)');
});

it('lists package members with relative path and size after choosing a folder', async () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  const { container } = render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SDTM-DEV' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Upload Package' })[0]);
  const file = new File(['run;'], 'dm.sas');
  Object.defineProperty(file, 'webkitRelativePath', { value: 'sdtm/programs/dm.sas' });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => new TextEncoder().encode('run;').buffer });
  const folder = container.ownerDocument.querySelector('input[webkitdirectory]') as HTMLInputElement;
  fireEvent.change(folder, { target: { files: [file] } });
  await screen.findByText('programs/dm.sas');
  const table = screen.getByLabelText('Package files');
  expect(within(table).getByText('Relative path')).toBeVisible();
  expect(within(table).getByText('programs/dm.sas')).toBeVisible();
  expect(within(table).getByText('4 bytes')).toBeVisible();
  expect(screen.getByRole('textbox', { name: 'Package name' })).toHaveValue('sdtm');
});

it('labels Raw Data Spec document types with the PM catalog names', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Raw Data Spec' }));
  fireEvent.click(screen.getAllByRole('button', { name: 'Upload File' })[0]);
  fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Document type' }));
  expect(screen.getAllByRole('option').map((option) => option.textContent))
    .toEqual(['Raw Data Spec', 'CRF / eCRF Export', 'aCRF', 'Independent ALS / SDS']);
});

it('locks referenced rows and replaces an unreferenced version through the row menu', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));

  fireEvent.click(screen.getByRole('button', { name: /More actions for STU-001 SAP v3.0/i }));
  expect(screen.getByRole('menuitem', { name: 'Update File' })).toHaveAttribute('aria-disabled', 'true');
  // 行菜单与抽屉 More 同一份清单
  expect(screen.getAllByRole('menuitem').map((item) => item.textContent))
    .toEqual(['Download', 'Preview', 'Upload new version', 'Update File', 'Archive version']);
  fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Update File' }), { key: 'Escape' });

  fireEvent.click(screen.getByRole('button', { name: /More actions for STU-001 SAP v1.0/i }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Update File' }));
  const modal = screen.getByRole('dialog', { name: 'Update File' });
  expect(within(modal).getByRole('textbox', { name: 'Version' })).toHaveValue('v1.0');
  expect(within(modal).getByRole('textbox', { name: 'Version' })).toHaveAttribute('readonly');
  fireEvent.change(within(modal).getByTestId('wiz-upload-input'), {
    target: { files: [new File(['replacement'], 'updated-sap.txt')] },
  });
  fireEvent.click(within(modal).getByRole('button', { name: 'Save File' }));
  expect(screen.getAllByText('updated-sap.txt').length).toBeGreaterThan(0);
});

it('explains an active reference and marks an unused version as archived across views', async () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));

  fireEvent.click(screen.getByRole('button', { name: /More actions for STU-001 SAP v3.0/i }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Archive version' }));
  // ISP-249：被 Active Event 引用时确认框说明原因、核对 File / Version，只能 Close
  const blockedDialog = screen.getByRole('dialog', { name: 'Archive Version?' });
  expect(blockedDialog).toHaveTextContent('This version is referenced by an active Event. Archive is unavailable.');
  expect(blockedDialog).toHaveTextContent('STU-001-SAP-v3.0-sample.txt');
  expect(within(blockedDialog).queryByRole('button', { name: 'Archive version' })).not.toBeInTheDocument();
  fireEvent.click(within(blockedDialog).getAllByRole('button', { name: 'Close' }).at(-1)!);
  expect(screen.queryByRole('dialog', { name: 'Archive Version?' })).not.toBeInTheDocument();

  const unused = screen.getByRole('row', { name: /STU-001-SAP-v1.0-sample/ });
  fireEvent.click(within(unused).getByRole('button', { name: /More actions/ }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Archive version' }));
  const confirmation = screen.getByRole('dialog', { name: 'Archive Version?' });
  fireEvent.click(within(confirmation).getByRole('button', { name: 'Archive version' }));
  const marker = within(unused).getByRole('img', { name: 'Archived' });
  expect(marker).toBeVisible();
  fireEvent.mouseEnter(marker);
  expect(await screen.findByText('Archived', { selector: '[role="tooltip"] *' })).toBeVisible();
  fireEvent.mouseLeave(marker);
  // 已归档版本不能下载 / 替换 / 再归档，仍可预览和升版（ISP-249，与抽屉 More 一致）
  fireEvent.click(within(unused).getByRole('button', { name: /More actions/ }));
  expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Preview', 'Upload new version']);
  fireEvent.click(within(unused).getByRole('button', { name: /More actions/ }));
  fireEvent.click(unused);
  const drawer = screen.getByRole('complementary', { name: 'Asset version' });
  expect(within(drawer).getByText('Archived', { selector: 'dt' }).nextElementSibling).toHaveTextContent(/by User Name$/);
  const versionField = within(drawer).getByText('Version', { exact: true }).nextElementSibling as HTMLElement;
  expect(within(versionField).getByRole('img', { name: 'Archived' })).toBeVisible();
  expect(within(drawer).queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  fireEvent.click(within(drawer).getByText('Version history'));
  expect(within(drawer).getAllByRole('img', { name: 'Archived' })).toHaveLength(2);
  fireEvent.click(within(drawer).getByRole('button', { name: /^v2\.0/ }));
  expect(within(drawer).getByRole('button', { name: /^v1\.0 Archived/ })).toBeVisible();
});

it('shows Document role only on Protocol / SAP forms and Source versions only where the PM map applies', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Protocol' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upload File' }));
  let modal = screen.getByRole('dialog');
  expect(within(modal).getByText('Document role')).toBeVisible();
  expect(within(modal).getByRole('combobox', { name: 'Generated on' })).toHaveTextContent('Select date');
  expect(within(modal).getByRole('combobox', { name: 'Effective date' })).toBeVisible();
  expect(modal.querySelector('input[type="date"]')).toBeNull();
  expect(within(modal).getByRole('textbox', { name: 'Source note' })).toBeVisible();
  expect(within(modal).queryByText('Source versions')).not.toBeInTheDocument();
  fireEvent.click(within(modal).getByRole('button', { name: 'Cancel' }));

  fireEvent.click(screen.getByRole('button', { name: 'ADaM Spec' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upload File' }));
  modal = screen.getByRole('dialog');
  expect(within(modal).queryByText('Document role')).not.toBeInTheDocument();
  expect(within(modal).getByRole('combobox', { name: 'Generated on' })).toBeVisible();
  expect(within(modal).getByText('Source versions')).toBeVisible();
});

it('shows version attributes in the drawer, with Document role only for Protocol / SAP', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));
  fireEvent.click(screen.getByRole('row', { name: /STU-001-SAP-v1.0-sample/ }));
  const meta = () => document.querySelector('.asset-drawer__metadata') as HTMLElement;
  let drawer = meta();
  expect(within(drawer).getByText('Document role')).toBeVisible();
  expect(within(drawer).getByText('Sub-version')).toBeVisible();
  expect(within(drawer).getByText('Generated on')).toBeVisible();
  expect(within(drawer).getByText('Format')).toBeVisible();
  expect(within(drawer).getByText('Artifact Type').nextElementSibling).toHaveTextContent('SAP');
  expect(within(drawer).getByText('Origin').nextElementSibling).toHaveTextContent('External upload');
  expect(within(drawer).queryByText('Source note')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'SDTM Spec' }));
  fireEvent.click(screen.getAllByRole('row')[1]);
  drawer = meta();
  expect(within(drawer).queryByText('Document role')).not.toBeInTheDocument();
  expect(within(drawer).getByText('Effective date')).toBeVisible();

  fireEvent.click(screen.getByRole('button', { name: 'Mock Shell' }));
  fireEvent.click(screen.getAllByRole('row')[1]);
  drawer = meta();
  expect(within(drawer).getByText('Artifact Type').nextElementSibling).toHaveTextContent('Mock Shell');
  expect(within(drawer).getByText('Origin').nextElementSibling).toHaveTextContent(/Promoted from/);
});

it('fills Generated on through the date-only picker and shows it in the drawer', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SDTM Spec' }));
  fireEvent.click(screen.getByRole('button', { name: 'Upload File' }));
  const modal = screen.getByRole('dialog');
  fireEvent.change(within(modal).getByTestId('wiz-upload-input'), { target: { files: [new File(['spec'], 'sdtm-spec.xlsx')] } });
  expect(modal.querySelector('.wiz-upload__zone')).toBeNull();
  expect(within(modal).getByText('sdtm-spec.xlsx')).toBeVisible();
  fireEvent.mouseDown(within(modal).getByRole('combobox', { name: 'Generated on' }));
  const picker = screen.getByRole('dialog', { name: 'Choose date' });
  fireEvent.change(within(picker).getByRole('textbox', { name: 'Start date' }), { target: { value: '11/02/2026' } });
  fireEvent.blur(within(picker).getByRole('textbox', { name: 'Start date' }));
  fireEvent.keyDown(picker, { key: 'Escape' });
  expect(within(modal).getByRole('combobox', { name: 'Generated on' })).toHaveTextContent('11/02/2026');
  fireEvent.click(within(modal).getByRole('button', { name: 'Upload File' }));
  const drawer = document.querySelector('.asset-drawer__metadata') as HTMLElement;
  expect(within(drawer).getByText('Generated on').nextElementSibling).toHaveTextContent('Nov 2, 2026');
});

it('uploads a new version from the drawer More menu with the artifact preselected', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));
  fireEvent.click(screen.getByRole('row', { name: /STU-001-SAP-v1.0-sample/ }));
  const drawer = screen.getByRole('complementary', { name: 'Asset version' });
  fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Upload new version' }));
  const modal = screen.getByRole('dialog', { name: 'Upload File' });
  expect(within(modal).getByRole('combobox', { name: 'Artifact to version' })).toHaveTextContent('STU-001-SAP-v3.0-sample.txt');
  expect(within(modal).getByRole('textbox', { name: 'Version' })).toHaveValue('3.1');
});

it('explains the next step when Update File is blocked and describes what it changes', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));
  fireEvent.click(screen.getByRole('button', { name: /More actions for STU-001 SAP v3.0/i }));
  expect(screen.getByRole('menuitem', { name: 'Update File' }))
    .toHaveAttribute('aria-description', 'Referenced by an Event. Upload a new version instead.');
  fireEvent.keyDown(screen.getByRole('menuitem', { name: 'Update File' }), { key: 'Escape' });
  fireEvent.click(screen.getByRole('button', { name: /More actions for STU-001 SAP v1.0/i }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Update File' }));
  expect(within(screen.getByRole('dialog', { name: 'Update File' }))
    .getByText('Replaces the content of this version. The version number stays the same.')).toBeVisible();
});

it('puts single-file actions in the drawer More menu, ordered by frequency', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);

  fireEvent.click(screen.getByRole('button', { name: 'Study Asset actions' }));
  expect(screen.getByRole('menuitem', { name: 'Download All' })).toBeVisible();
  expect(screen.getByRole('menuitem', { name: 'Download Latest' })).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Study Asset actions' }));

  // 单文件：字段区无按钮，操作都在标题行 More 菜单
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));
  fireEvent.click(screen.getByRole('row', { name: /STU-001-SAP-v1.0-sample/ }));
  let drawer = screen.getByRole('complementary', { name: 'Asset version' });
  expect(within(drawer).queryByRole('button', { name: 'Download' })).not.toBeInTheDocument();
  fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));
  expect(within(screen.getAllByRole('menu').at(-1)!).getAllByRole('menuitem').map((item) => item.textContent))
    .toEqual(['Download', 'Preview', 'Upload new version', 'Update File', 'Archive version']);
  fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));

  // 代码包：More 里是 Download ZIP；预览成员旁 Download selected file
  fireEvent.click(screen.getByRole('button', { name: /^SDTM-DEV/ }));
  fireEvent.click(screen.getAllByRole('row')[1]);
  drawer = screen.getByRole('complementary', { name: 'Asset version' });
  fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));
  expect(screen.getByRole('menuitem', { name: 'Download ZIP' })).toBeVisible();
  fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));
  fireEvent.click(within(within(drawer).getByRole('region', { name: 'Preview files' })).getAllByRole('button')[0]);
  expect(within(drawer).getByRole('button', { name: 'Download selected file' })).toBeVisible();
});

it('opens the drawer with the preview shown when Preview is chosen from a row menu', async () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'SAP' }));
  fireEvent.click(screen.getByRole('button', { name: /More actions for STU-001 SAP v1.0/i }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Preview' }));
  const drawer = screen.getByRole('complementary', { name: 'Asset version' });
  expect(await within(drawer).findByRole('region', { name: 'File preview' })).toHaveTextContent('Version: v1.0');
});

it('shows the upload CTA only in the empty state when a category has no versions', () => {
  resetDb();
  closeModal();
  setDuty('Study Admin');
  window.history.replaceState(null, '', '#/study/STU-001/asset');
  window.dispatchEvent(new HashChangeEvent('hashchange'));
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: /^SDTM-QC/ }));
  expect(screen.getAllByRole('button', { name: 'Upload Package' })).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: /^SDTM-DEV/ }));
  expect(screen.getAllByRole('button', { name: 'Upload Package' })).toHaveLength(1);
});
