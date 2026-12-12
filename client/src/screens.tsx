// Which component a menu entry ("view") opens. Shared by the desktop MDI shell and the mobile shell.
import { Ctx } from './api';
import { MasterGrid } from './components/MasterGrid';
import { ClientMaster } from './components/ClientMaster';
import { WatchList } from './components/WatchList';
import { RateRegister, FutureTrans, TrnBase, Options, PositionAction, Margins, Demat, Voucher, Settlement, Reports, Import, Backup, Calc, BankData, OptionPosting, ChangePassword, Utility, Planned, UsersDevices } from './pages';

export function Screen({ view, label, ctx }: { view: string; label: string; ctx: Ctx }) {
  if (view === 'm:MEMB_MAST') return <ClientMaster ctx={ctx} />;
  if (view.startsWith('m:')) return <MasterGrid table={view.slice(2)} ctx={ctx} />;
  if (view === 'rates') return <RateRegister ctx={ctx} />;
  if (view.startsWith('future:')) return <FutureTrans key={view} ctx={ctx} base={view.split(':')[1] as TrnBase} />;
  if (view.startsWith('options:')) return <Options ctx={ctx} segment={view.split(':')[1]} />;
  if (view.startsWith('posaction:')) return <PositionAction ctx={ctx} mode={view.split(':')[1] as 'C' | 'D'} />;
  if (view === 'margins') return <Margins ctx={ctx} />;
  if (view === 'demat') return <Demat ctx={ctx} />;
  if (view === 'bankdata') return <BankData ctx={ctx} />;
  if (view.startsWith('voucher:')) return <Voucher ctx={ctx} dbCode={view.split(':')[1]} />;
  if (view === 'settle') return <Settlement ctx={ctx} title={label} />;
  if (view === 'optsettle') return <OptionPosting ctx={ctx} />;
  if (view === 'users') return <UsersDevices ctx={ctx} />;
  if (view === 'changepw') return <ChangePassword ctx={ctx} />;
  if (view.startsWith('util:')) return <Utility ctx={ctx} action={view.slice(5)} />;
  if (view.startsWith('rptdb:')) return <Reports ctx={ctx} kind="dbook" arg={view.split(':')[1]} label={label} />;
  if (view.startsWith('rpt:')) return <Reports ctx={ctx} kind={view.split(':')[1]} label={label} />;
  if (view.startsWith('import:')) return <Import ctx={ctx} excnCode={view.split(':')[1]} />;
  if (view === 'backup') return <Backup />;
  if (view === 'calc') return <Calc />;
  if (view === 'watch') return <WatchList />;
  return <Planned label={label} />;
}
