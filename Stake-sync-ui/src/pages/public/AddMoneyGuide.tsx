import { AlertTriangle, ArrowUpRight, Landmark, ShieldCheck, Wallet as WalletIcon } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { CtaBand, Faq, PageIntro, SectionHead } from '../../components/marketing'
import { Button } from '../../components/ui'
import { cx } from '../../lib/format'
import { network } from '../../lib/network'
import { useReveal } from '../../lib/useReveal'

const fromExchange = [
  ['Copy your Stake-Sync address', 'Open Wallet, tap Add money and copy the address under Send USDC. It’s the same every time.'],
  ['Buy USDC on an exchange', 'Binance, Bybit, KuCoin, OKX and Coinbase all sell it. Pay by card, bank transfer or P2P in your local currency.'],
  ['Start a withdrawal of USDC', 'In the exchange, go to Withdraw (sometimes called Send), pick USDC and paste your address.'],
  ['Choose the Solana network', 'The exchange lists several networks for USDC. Pick Solana (it may say SOL or SPL). Any other network can lose the money.'],
  ['Check the address and send', 'Compare the first and last four characters with your Stake-Sync address. Your first time, send a small amount to test.'],
  ['Watch it arrive', 'It usually shows in your balance within a minute. The exchange takes a small withdrawal fee; Stake-Sync charges nothing to add money.'],
]

const fromWallet = [
  ['Open Phantom, Solflare or Backpack', 'Any Solana wallet works, as long as it holds USDC.'],
  ['Send USDC to your Stake-Sync address', 'Or skip the copying: in Wallet, tap Add money, then Connect a wallet, and use that wallet directly.'],
  ['Only holding SOL?', 'Connect the wallet and tap Convert SOL to USDC. Your wallet approves the swap and you keep a little SOL for its fee.'],
]

const cashOut = [
  ['Copy your exchange’s USDC deposit address', 'In the exchange, go to Deposit, pick USDC and choose the Solana network. Copy that address.'],
  ['Withdraw from Stake-Sync', 'In Wallet, tap Withdraw, paste the address and enter the amount. Your wallet approves it.'],
  ['Sell on the exchange', 'Once it arrives, sell the USDC for your local currency and withdraw to your bank, or keep it as dollars.'],
]

/** Step-by-step guide to adding USDC to a Stake-Sync balance, and taking it out again. */
export function AddMoneyGuide() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)

  return (
    <div ref={root}>
      <PageIntro
        title="Add money in a few minutes"
        intro="Your Stake-Sync balance is held in USDC, a digital US dollar, on the Solana network. Send it from an exchange or a crypto wallet, and only you can move it."
      >
        <Button to="/wallet" size="lg">
          Open my wallet
        </Button>
      </PageIntro>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-[120rem] px-4 py-16 sm:px-6 lg:px-12 2xl:px-16">
          <div className="flex items-start gap-4 rounded-3xl bg-gold-soft p-6 text-gold-ink sm:p-8">
            <AlertTriangle size={22} className="mt-0.5 shrink-0" />
            <div>
              <h2 className="font-sans text-lg font-semibold">Two rules that keep your money safe</h2>
              <ul className="mt-2 space-y-1 text-[16px]">
                <li>Send only USDC. Other coins sent to your address can’t be used and may be lost.</li>
                <li>Always choose the Solana network. USDC sent on another network can be lost.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <Steps icon={<Landmark size={20} />} title="From an exchange" intro="The usual way if you’re buying USDC for the first time." steps={fromExchange} />
      <Steps
        icon={<WalletIcon size={20} />}
        title="From a crypto wallet"
        intro="Already hold crypto on Solana? Send it straight across."
        steps={fromWallet}
        shaded
      />

      {network.test && (
        <section className="mx-auto max-w-[120rem] px-4 pt-20 sm:px-6 lg:px-12 2xl:px-16">
          <div className="rounded-3xl bg-cobalt-soft p-6 sm:p-8">
            <h2 className="font-sans text-lg font-semibold">Testing on devnet?</h2>
            <p className="mt-2 text-[16px] text-slate">
              Devnet uses free test USDC with no real value. Get some from{' '}
              <a href="https://faucet.circle.com" target="_blank" rel="noreferrer" className="font-semibold text-cobalt underline">
                Circle’s faucet
              </a>
              : choose USDC and Solana Devnet, then paste your Stake-Sync address. Test USDC only works on devnet, and real USDC only works on mainnet.
            </p>
          </div>
        </section>
      )}

      <Steps icon={<ArrowUpRight size={20} />} title="Taking money out" intro="Winnings and refunds land in your balance. Send them to an exchange to turn them into cash." steps={cashOut} />

      <section className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
        <SectionHead title="Questions" />
        <div className="mt-8">
          <Faq
            items={[
              { q: 'Do I need SOL for fees?', a: 'No. Stake-Sync pays the network fees for joining, sponsoring, claiming and withdrawing. You only need SOL if you send or convert money from your own wallet outside Stake-Sync.' },
              { q: 'How long does it take?', a: 'Solana confirms in seconds, so it usually shows within a minute. Some exchanges hold withdrawals for a few minutes of their own checks.' },
              {
                q: 'My USDC hasn’t arrived',
                a: (
                  <>
                    Check the withdrawal in your exchange: it should say completed, with the Solana network and your full address. If it does and your balance still hasn’t changed after 15 minutes, email{' '}
                    <a href="mailto:stakesync2@gmail.com" className="font-semibold text-cobalt underline">
                      stakesync2@gmail.com
                    </a>{' '}
                    with the transaction ID.
                  </>
                ),
              },
              { q: 'I sent it on the wrong network', a: 'Contact the exchange you sent from first; some can recover it. Stake-Sync can’t reach money sent on another network.' },
              {
                q: 'Is my money safe in Stake-Sync?',
                a: (
                  <span className="inline-flex items-start gap-2">
                    <ShieldCheck size={18} className="mt-1 shrink-0 text-calm" />
                    Your balance sits in a wallet only you control. When you join a challenge, the stake moves into an escrow on Solana that pays out by the rules you accepted. Stake-Sync can’t spend it.
                  </span>
                ),
              },
            ]}
          />
        </div>
      </section>

      <CtaBand title="Ready to put something on the line?" body="Create an account, add USDC and join your first challenge." />
    </div>
  )
}

function Steps({ icon, title, intro, steps, shaded }: { icon: ReactNode; title: string; intro: string; steps: string[][]; shaded?: boolean }) {
  return (
    <section className={shaded ? 'mt-20 border-y border-line bg-surface' : 'mt-20'}>
      <div className={shaded ? 'mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16' : 'mx-auto max-w-[120rem] px-4 sm:px-6 lg:px-12 2xl:px-16'}>
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ground ring-1 ring-line">{icon}</span>
          <SectionHead title={title} intro={intro} />
        </div>
        <ol data-reveal-group className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
          {steps.map(([t, body], i) => (
            <li key={t} className={cx('rounded-3xl p-6 ring-1 ring-line/70', shaded ? 'bg-ground' : 'bg-surface')}>
              <span className="font-display text-sm font-semibold text-cobalt tabular">Step {i + 1}</span>
              <h3 className="mt-1 font-sans text-lg font-semibold">{t}</h3>
              <p className="mt-1 text-[15px] text-slate">{body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}
