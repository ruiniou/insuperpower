import { emit } from './store';

/** 版本抽屉状态（原型 UI.drawer / UI.pw.drawer）：路由变化时清空，除非 go() 带 drawer；宽度跨打开保留 */
/** n：版本抽屉里要定位到的版本（内部序号） */
export type DrawerState = { kind: 'assetV' | 'dsV' | 'studyDetails'; id: string; n?: number; /** 打开 Asset 版本抽屉时直接显示预览（来自列表行菜单） */ preview?: boolean } | { kind: 'dsPkg'; pkgId: string } | null;
export const ui: { drawer: DrawerState; drawerWidth: number; /** Dataset 详情带多列表格，比其他抽屉宽，单独记宽度 */ dsDrawerWidth: number; pending: DrawerState | undefined } = { drawer: null, drawerWidth: 440, dsDrawerWidth: 560, pending: undefined };
export const openDrawer = (d: DrawerState) => { ui.drawer = d; emit(); };
export const setDrawerWidth = (w: number) => { ui.drawerWidth = w; emit(); };
export const setDsDrawerWidth = (w: number) => { ui.dsDrawerWidth = w; emit(); };
/** 路由切换时调用：有待定抽屉则打开，否则清空 */
export function applyPendingDrawer() { ui.drawer = ui.pending ?? null; ui.pending = undefined; }

/** 弹窗状态：由页头按钮 / 行菜单 / 抽屉按钮打开，StudyModals 统一渲染 */
export type ModalState =
  | { kind: 'createEvent'; sid: string }
  | { kind: 'uploadAsset'; sid: string; assetId: string | null; code: string; replaceVersion?: number }
  | { kind: 'uploadDataset'; sid: string; dsId: string | null; mode: string }
  | { kind: 'uploadDatasetPackage'; sid: string; type: 'RawData' | 'SDTM' | 'ADaM'; mode: 'Dummy' | 'PROD'; pkgId: string | null }
  | { kind: 'chooseDatasets'; eid: string; space: string }
  | { kind: 'addMembers'; sid: string; userId: string | null }
  | { kind: 'editMember'; sid: string; memberId: string }
  | { kind: 'removeMember'; sid: string; memberId: string }
  | { kind: 'changeBlinding'; sid: string; memberId: string }
  | { kind: 'transferAdmin'; sid: string }
  | { kind: 'deleteStudy'; sid: string }
  | { kind: 'archiveAssetVersion'; sid: string; assetId: string; n: number }
  | { kind: 'archiveStudy'; sid: string }
  | { kind: 'restoreStudy'; sid: string }
  | { kind: 'enableBlinding'; sid: string }
  | { kind: 'unblindStudy'; sid: string }
  | null;
export const modalUi: { modal: ModalState } = { modal: null };
export const openModal = (m: ModalState) => { modalUi.modal = m; emit(); };
export const closeModal = () => { modalUi.modal = null; emit(); };
