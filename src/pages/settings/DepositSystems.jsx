// Settings → Deposit Settings: the two deposit systems side by side.
//   Dynamic Deposit System: the existing payment methods; funds the fiat balance (unchanged).
//   Crypto Deposit System:  coin deposit addresses; funds each coin's wallet.
import { useSearchParams } from 'react-router-dom';
import { Landmark, Bitcoin } from 'lucide-react';
import { Page, Tabs } from '../../products/kit';
import DepositSettings from './DepositSettings';
import { CryptoDepositSettings } from '../../products/CryptoAdmin';

export default function DepositSystems() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('system') === 'crypto' ? 'crypto' : 'dynamic';
  return (
    <Page title="Deposit Settings" subtitle="Two deposit systems: payment methods that fund the fiat balance, and crypto addresses that fund each coin wallet." icon={tab === 'crypto' ? Bitcoin : Landmark}>
      <Tabs value={tab} onChange={(v) => setParams(v === 'crypto' ? { system: 'crypto' } : {})} tabs={[
        { value: 'dynamic', label: 'Dynamic Deposit System' },
        { value: 'crypto', label: 'Crypto Deposit System' }
      ]} />
      {tab === 'dynamic' ? <div className="-mx-4 md:-mx-6"><DepositSettings /></div> : <CryptoDepositSettings />}
    </Page>
  );
}
