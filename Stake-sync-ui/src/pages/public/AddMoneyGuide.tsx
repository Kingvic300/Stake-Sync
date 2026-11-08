import { AlertTriangle, ArrowUpRight, Landmark, ShieldCheck, Wallet as WalletIcon } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { CtaBand, Faq, PageIntro, SectionHead } from '../../components/marketing'
import { Button } from '../../components/ui'
import { cx } from '../../lib/format'
import { useReveal } from '../../lib/useReveal'

const inNaira = [
  ['Open Wallet and tap Buy credits', 'Pick Card or Bank transfer and enter how many credits you want. One credit is one US dollar.'],
  ['Pay in naira', 'The checkout shows the naira price before you pay. Cards go through Paystack; bank transfers go to the account shown.'],
  ['Credits land in your balance', 'Usually within a minute of the payment clearing. They’re bought credits: stake them, or withdraw them later.'],
]

const inUsdc = [
  ['Get your memo', 'In Wallet, tap Buy credits, then Stellar, then Get my memo. Copy the Stellar address and your memo number.'],
  ['Send USDC on the Stellar network', 'From an exchange (Binance, Bybit, KuCoin, OKX, Coinbase) or a Stellar wallet such as LOBSTR or Freighter. Paste the address, and put your memo in the Memo (or Memo ID, or Tag) field.'],
  ['Check and send', 'Compare the first and last four characters of the address. Your first time, send a small amount to test.'],
  ['Watch it arrive', 'Stellar settles in seconds. 1 USDC becomes 1 bought credit. Stake-Sync charges nothing; the exchange may take a small withdrawal fee.'],
]

const cashOut = [
  ['Add where the money goes', 'In Wallet, tap Withdraw, then add a Nigerian bank account (paid in naira) or a Stellar USDC address. New details wait a short while before money can go to them, to keep your account safe.'],
  ['Ask for the amount', 'Withdraw any bought credits, including winnings from bought-credit challenges. Welcome credits are play money and can’t be withdrawn.'],
  ['We send it', 'The team checks each request and sends it within 2–3 working days. You can cancel until it’s approved, and we’ll tell you when it goes.'],
]

/** Step-by-step guide to buying credits with naira or USDC on Stellar, and withdrawing them. */
export function AddMoneyGuide() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)

  return (
    <div ref={root}>
      <PageIntro
        title="Buy credits in a few minutes"
        intro="Everything on Stake-Sync runs on credits. One credit is one US dollar. Pay in naira by card or bank transfer, or send USDC on the Stellar network."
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
              <h2 className="font-sans text-lg font-semibold">Sending USDC? Two rules keep it safe</h2>
              <ul className="mt-2 space-y-1 text-[16px]">
                <li>Send only USDC, on the Stellar network. XLM, other coins or other networks aren’t credited and may be lost.</li>
                <li>Always include your memo. It’s how we know the money is yours.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <Steps icon={<Landmark size={20} />} title="Pay in naira" intro="The simplest way: your card or a bank transfer." steps={inNaira} />
      <Steps icon={<WalletIcon size={20} />} title="Pay in USDC" intro="Already hold USDC? Send it on Stellar from an exchange or wallet." steps={inUsdc} shaded />

      <Steps icon={<ArrowUpRight size={20} />} title="Taking money out" intro="Bought credits and what you win with them can go to your bank or out as USDC." steps={cashOut} />

      <section className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
        <SectionHead title="Questions" />
        <div className="mt-8">
          <Faq
            items={[
              { q: 'What’s the difference between bought and welcome credits?', a: 'Bought credits are paid for, and so is anything you win with them: you can withdraw them. Welcome credits are a free gift for trying challenges. They’re play money, can’t be withdrawn, and the two never mix in one challenge.' },
              { q: 'Do I need XLM for fees?', a: 'Only your exchange or wallet’s own network fee when you send USDC, which is a fraction of a cent on Stellar. Stake-Sync charges nothing to buy credits with USDC.' },
              {
                q: 'My USDC hasn’t arrived',
                a: (
                  <>
                    Check the withdrawal in your exchange: it should say completed, on the Stellar network, with our address and your memo. Then open Buy credits, Stellar, and tap I’ve sent it. Still nothing after 15 minutes? Email{' '}
                    <a href="mailto:stakesync2@gmail.com" className="font-semibold text-cobalt underline">
                      stakesync2@gmail.com
                    </a>{' '}
                    with the transaction ID.
                  </>
                ),
              },
              { q: 'I forgot the memo, or used the wrong network', a: 'Email us with the transaction ID. Without a memo we can usually match it by hand and refund it. Money sent on another network can only be recovered by the exchange you sent it from, if at all.' },
              {
                q: 'Is my money safe in Stake-Sync?',
                a: (
                  <span className="inline-flex items-start gap-2">
                    <ShieldCheck size={18} className="mt-1 shrink-0 text-calm" />
                    A stake is locked to its challenge and paid out only by the rules everyone accepted, which can’t change once people join. Withdrawals go only to the bank account or address you saved, after a safety wait for new details.
                  </span>
                ),
              },
            ]}
          />
        </div>
      </section>

      <CtaBand title="Ready to put something on the line?" body="Create an account, buy credits and join your first challenge." />
    </div>
  )
}

function Steps({ icon, title, intro, steps, shaded }: { icon: ReactNode; title: string; intro: string; steps: string[][]; shaded?: boolean }) {
  return (
    <section className={shaded ? 'mt-20 border-y border-line bg-surface' : 'mt-20'}>
      <div className={shaded ? 'mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16' : 'mx-auto max-w-[120rem] px-4 sm:px-6 lg:px-12 2xl:px-16'}>
        <div className="flex items-start gap-4">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ground">{icon}</span>
          <SectionHead title={title} intro={intro} />
        </div>
        <ol data-reveal-group className="mt-10 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-3">
          {steps.map(([t, body], i) => (
            <li key={t} className={cx('rounded-3xl p-6', shaded ? 'bg-ground' : 'bg-surface')}>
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
