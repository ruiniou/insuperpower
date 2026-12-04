import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { resetReviewUi } from '../../store/review';
import { S } from '../../store/selectors';
import { resetDb } from '../../store/store';
import { ReviewShellPage } from './ReviewShellPage';
import { issuesOf, titleLine, typeLabel, withDec } from './shellModel';
import { hist, outputDef, patchShell } from './shellStore';

const EID = 'EVT-003';
beforeEach(() => { resetDb(); resetReviewUi(); const e = S.event(EID)!; e.flow.st.toc = 'locked'; e.flow.st.shell = 'review'; });
const paper = () => document.querySelector('.rv-paper') as HTMLElement;
const confirmBtn = () => screen.queryByRole('button', { name: 'Confirm Scope' });
const lockBtn = () => screen.getByRole('button', { name: /^Approve$/ });

describe('标题拼接（3.4）', () => {
  it('Section 14 的 Listing 显示为 Table；人群为空时括号一并省略', () => {
    expect(typeLabel('14.2.1', 'Listing')).toBe('Table');
    expect(typeLabel('16.2.3.1', 'Listing')).toBe('Listing');
    expect(titleLine('Summary of Demographics', 'FAS')).toBe('Summary of Demographics (Full Analysis Set)');
    expect(titleLine('Summary of Demographics', '')).toBe('Summary of Demographics');
  });
  it('小数位占位按位加减', () => {
    expect(withDec('xx.x (xx.xx)', 1)).toBe('xx.xx (xx.xxx)');
    expect(withDec('xx.x', -1)).toBe('xx');
  });
});

describe('Shell 编辑器', () => {
  it('有 Review points 时 Confirm Scope 仍可点（3.2）', () => {
    render(<ReviewShellPage eid={EID} />);
    const n = issuesOf(hist(EID, 'i1')!.doc).length;
    expect(n).toBeGreaterThan(0);
    expect((confirmBtn() as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(confirmBtn()!);
    expect(confirmBtn()).toBeNull();
    expect(screen.getByText('Confirmed v1')).toBeTruthy();
  });

  it('Lock 只要求每张 Shell 已确认，Review points 不阻塞；确认后再改需重新确认', () => {
    render(<ReviewShellPage eid={EID} />);
    expect(lockBtn().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(confirmBtn()!);
    act(() => patchShell(EID, { sel: 'i3' }));
    fireEvent.click(confirmBtn()!);
    expect(lockBtn().getAttribute('aria-disabled')).toBeNull();
    // 改动后确认失效
    fireEvent.click(within(paper()).getByText('S001'));
    fireEvent.click(within(paper()).getByText('S001'));
    const input = screen.getByRole('textbox', { name: /Screening No\./ });
    fireEvent.change(input, { target: { value: 'S009' } });
    fireEvent.blur(input);
    expect(screen.queryByText('Confirmed v1')).toBeNull();
    expect(confirmBtn()).toBeTruthy();
    expect(lockBtn().getAttribute('aria-disabled')).toBe('true');
  });

  it('单元格可改，一次编辑只记一条撤销（3.1、3.7）', () => {
    render(<ReviewShellPage eid={EID} />);
    const row = document.getElementById('row-g-q1-l1')!;
    fireEvent.click(row);
    fireEvent.click(within(row).getAllByText('xx.x (xx.xx)')[0]);
    const input = screen.getByRole('textbox', { name: /Mean \(SD\), Sequence 1/ });
    fireEvent.change(input, { target: { value: 'x' } });
    fireEvent.change(input, { target: { value: 'xx.x (xx.x)' } });
    fireEvent.blur(input);
    expect(within(row).getByText('xx.x (xx.x)')).toBeTruthy();
    expect(hist(EID, 'i1')!.past.length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(within(row).queryByText('xx.x (xx.x)')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(within(row).getByText('xx.x (xx.x)')).toBeTruthy();
  });

  it('题名与人群与 TOC 共用；人群改为 None 后标题省略括号，并提示核对结果', () => {
    render(<ReviewShellPage eid={EID} />);
    const tt = document.querySelector('.rv-paper__tt') as HTMLElement;
    fireEvent.click(tt);
    fireEvent.click(tt);
    const input = screen.getByRole('textbox', { name: 'Output title' });
    fireEvent.change(input, { target: { value: 'Demographics' } });
    fireEvent.blur(input);
    expect(outputDef(EID, 'i1').title).toBe('Demographics');

    // 人群在标题上点开局部修改层：选值 + 受影响结果 + Apply，不填原因
    fireEvent.click(screen.getByRole('button', { name: 'Change analysis population' }));
    expect(screen.getByText(/This output 14\.1\.3\.1: title, Output spec and \d+ result rows/)).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'None' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(outputDef(EID, 'i1')).toEqual({ title: 'Demographics', pop: '' });
    expect(within(tt).getByText('Demographics')).toBeTruthy();
    expect(issuesOf(hist(EID, 'i1')!.doc).some((i) => i.kind === 'Results')).toBe(true);
  });

  it('行菜单：在下方插入行并进入编辑，删除整块', () => {
    render(<ReviewShellPage eid={EID} />);
    const row = document.getElementById('row-g-q2')!;
    fireEvent.click(row);
    fireEvent.click(within(row).getByRole('button', { name: /Row actions/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Insert row below' }));
    expect(screen.getByRole('textbox', { name: 'Row label' })).toBeTruthy();
    fireEvent.blur(screen.getByRole('textbox', { name: 'Row label' }));

    const age = document.getElementById('row-g-q1')!;
    fireEvent.click(age);
    fireEvent.click(within(age).getByRole('button', { name: /Row actions/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete block' }));
    expect(document.getElementById('row-g-q1')).toBeNull();
    expect(document.getElementById('row-g-q1-l0')).toBeNull();
    // 缺块成为可定位、可恢复的 Review point
    expect(issuesOf(hist(EID, 'i1')!.doc).some((i) => i.id === 'add-q1')).toBe(true);
  });

  it('编辑框：必填项清空时报错，失焦恢复原值且不记撤销；Esc 放弃本次编辑', () => {
    render(<ReviewShellPage eid={EID} />);
    const row = document.getElementById('row-g-q2')!;
    fireEvent.click(row);
    fireEvent.click(within(row).getByText('Sex, n (%)'));
    let input = screen.getByRole('textbox', { name: 'Row label' });
    fireEvent.change(input, { target: { value: ' ' } });
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe('Enter a row label');
    fireEvent.blur(input);
    expect(within(row).getByText('Sex, n (%)')).toBeTruthy();
    expect(hist(EID, 'i1')!.past.length).toBe(0);

    fireEvent.click(within(row).getByText('Sex, n (%)'));
    input = screen.getByRole('textbox', { name: 'Row label' });
    fireEvent.change(input, { target: { value: 'Gender' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(within(row).getByText('Sex, n (%)')).toBeTruthy();
  });

  it('问题只说明不给修复按钮；在 Shell 上改到问题消失后自动跳到下一条；依据显示 SAP 原句摘录', () => {
    render(<ReviewShellPage eid={EID} />);
    const items = () => document.querySelectorAll('.rv-sb__iss');
    fireEvent.click(items()[0] as HTMLElement); // Condition：Of childbearing potential
    expect(screen.getAllByText(/Demographics: age, sex/).length).toBeGreaterThan(0);
    expect(document.querySelector('.rv-sb .wiz-button')).toBeNull(); // 面板里没有修复按钮
    // 在 Shell 上修：行菜单 Add condition，一键用 SAP 条件
    const row = document.getElementById('row-g-q3')!;
    fireEvent.click(within(row).getByRole('button', { name: /Row actions/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add condition' }));
    fireEvent.click(screen.getByRole('button', { name: 'Use "Females only"' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    // 自动跳到下一条：Missing（Ethnicity），只作提醒
    expect(document.querySelector('.rv-sb .wiz-panelhead__title')?.textContent).toBe('Ethnicity (missing)');
    // 回到列表打开 Unknown，在占位行上改名即视为已决定，问题消失后回到列表（只剩 Missing 时跳到它）
    fireEvent.click(screen.getByRole('button', { name: /Back to/ }));
    const unk = [...items()].find((x) => x.textContent?.includes('race')) as HTMLElement;
    fireEvent.click(unk);
    const tbd = document.getElementById('row-g-q4-u')!;
    fireEvent.click(within(tbd).getByText('Category levels TBD'));
    const fld = screen.getByRole('textbox', { name: 'Row label' });
    fireEvent.change(fld, { target: { value: 'Asian' } }); fireEvent.blur(fld);
    expect(issuesOf(hist(EID, 'i1')!.doc).some((i) => i.kind === 'Unknown')).toBe(false);
    expect(document.querySelector('.rv-sb .wiz-panelhead__title')?.textContent).toBe('Ethnicity (missing)');
  });

  it('人群改动后的 Results 提示在 Confirm Scope 时消除', () => {
    render(<ReviewShellPage eid={EID} />);
    fireEvent.click(document.querySelector('.rv-paper__tt') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Change analysis population' }));
    fireEvent.click(screen.getByRole('radio', { name: 'SS' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(issuesOf(hist(EID, 'i1')!.doc).some((i) => i.kind === 'Results')).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm Scope' }));
    expect(issuesOf(hist(EID, 'i1')!.doc).some((i) => i.kind === 'Results')).toBe(false);
  });

  it('SAP 原文在依据面板下方；选中对象时定位到依据段落', async () => {
    render(<ReviewShellPage eid={EID} />);
    expect(document.querySelector('.rv-sb .rv-src')).toBeTruthy();
    fireEvent.click(document.querySelectorAll('.rv-sb__iss')[0] as HTMLElement);
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(document.querySelector('.rv-src .rv-para.is-focus')?.id).toBe('sap-P181');
  });

  it('行的适用条件在行上修改：从行菜单打开，可一键用 SAP 条件；依据面板只读、无 Revise 表单', () => {
    render(<ReviewShellPage eid={EID} />);
    const row = document.getElementById('row-g-q3')!;
    fireEvent.click(row);
    expect(screen.queryByRole('button', { name: 'Revise' })).toBeNull();
    expect(screen.queryByRole('textbox', { name: /Reason/ })).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: /Row actions/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add condition' }));
    expect(screen.getByText(/"Of childbearing potential, n \(%\)" and its 2 sub-rows/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Use "Females only"' }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));
    expect(within(row).getByRole('button', { name: 'Change condition' }).textContent).toBe('(Females only)');
    expect(issuesOf(hist(EID, 'i1')!.doc).some((i) => i.kind === 'Condition')).toBe(false);
  });

  it('脚注与结果表达在 Shell 上编辑：脚注手柄改范围 / 删除，行菜单加脚注，工具条切换结果表达；依据面板无可编辑控件', () => {
    render(<ReviewShellPage eid={EID} />);
    // 行菜单加脚注：新脚注关联到该变量块并进入编辑
    const sex = document.getElementById('row-g-q2')!;
    fireEvent.click(sex);
    fireEvent.click(within(sex).getByRole('button', { name: /Row actions/ }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add footnote' }));
    const fld = screen.getByRole('textbox', { name: 'Footnote' });
    fireEvent.change(fld, { target: { value: 'Sex as reported at screening.' } }); fireEvent.blur(fld);
    const added = hist(EID, 'i1')!.doc.foots.find((f) => f.text === 'Sex as reported at screening.')!;
    expect(added.scope).toBe('g-q2');
    expect(within(sex).getByText('1')).toBeTruthy(); // 行标签上的脚注编号
    // 依据面板不再有结果表达、适用范围、Delete
    expect(document.querySelector('.rv-sb .wiz-segmented')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Applies to' })).toBeNull();
    // 脚注手柄：改范围为整份输出
    const fn = document.getElementById('fn-' + added.id)!;
    fireEvent.click(within(fn).getByRole('button', { name: 'Footnote actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Scope and type' }));
    expect(screen.getByText(/gets the footnote mark|applies to the whole output/)).toBeTruthy();
    // 工具条结果表达：选中分类变量块后可用
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(sex);
    fireEvent.click(within(screen.getByRole('toolbar', { name: 'Shell editing tools' })).getByRole('button', { name: 'n (%)' }));
    fireEvent.click(screen.getByRole('menuitem', { name: '%' }));
    expect(within(sex).getByText(/Sex, %/)).toBeTruthy();
  });

  it('Output spec 页签一次展示人群、记录范围、方法与来源', () => {
    render(<ReviewShellPage eid={EID} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Output spec' }));
    ['Population', 'Inclusion & records returned', 'Method', 'Source'].forEach((k) => expect(screen.getByText(k)).toBeTruthy());
    expect(screen.getByText('Full Analysis Set')).toBeTruthy();
  });

  it('Shell 已锁定时只读：不显示 Confirm 与行手柄', () => {
    S.event(EID)!.flow.st.shell = 'locked';
    render(<ReviewShellPage eid={EID} />);
    expect(confirmBtn()).toBeNull();
    const row = document.getElementById('row-g-q1')!;
    fireEvent.click(row);
    expect(within(row).queryByRole('button', { name: /Row actions/ })).toBeNull();
  });
});
