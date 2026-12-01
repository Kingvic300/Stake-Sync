import { ArrowUpRight, KeyRound, ShieldCheck } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import { CtaBand, Faq, PageIntro, SectionHead } from '../../components/marketing'
import { Button } from '../../components/ui'
import { VeilMark } from '../../components/VeilMark'
import { cx } from '../../lib/format'
import { useReveal } from '../../lib/useReveal'

const payWithVeil = [
  ['Open Buy credits', 'In Wallet, tap Buy credits. The Veil tab is the way to add money.'],
  ['Connect Veil once', 'Tap Connect Veil. Veil opens: create your wallet or unlock it with your passkey. On a computer without a fingerprint reader, use a security key such as a YubiKey.'],
  ['Choose an amount and pay', 'Enter how many USDC, from 1 up to 1,000 at a time. One USDC is ten credits. Tap Pay with Veil, then approve the payment with your passkey.'],
  ['We confirm it on Stellar', 'Stake-Sync checks the payment on the Stellar network before adding credits. This usually takes a few seconds. Credits are added once, so a payment is never counted twice.'],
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
        intro="Everything on Stake-Sync runs on credits. One US dollar is ten credits. Pay with Veil, from your passkey wallet, in USDC."
      >
        <Button to="/wallet" size="lg">
          Open my wallet
        </Button>
      </PageIntro>

      <section className="border-y border-line bg-surface">
        <div className="mx-auto max-w-[120rem] px-4 py-16 sm:px-6 lg:px-12 2xl:px-16">
          <div className="flex items-start gap-4 rounded-3xl bg-[#0F0F0F] p-6 text-white sm:p-8">
            <VeilMark size={44} className="mt-0.5 shrink-0" />
            <div>
              <h2 className="font-sans text-lg font-semibold">Payments are handled by Veil</h2>
              <p className="mt-2 text-[16px] text-white/70">
                Veil is a passkey wallet on Stellar. Your passkey approves every payment, there’s no seed phrase, and Stake-Sync never holds your keys. Veil’s own terms apply to your wallet.
              </p>
            </div>
          </div>
        </div>
      </section>

      <Steps icon={<KeyRound size={20} />} title="Pay with Veil" intro="Pay in USDC from your Veil wallet. It takes a few taps and your passkey." steps={payWithVeil} shaded />

      <Steps icon={<ArrowUpRight size={20} />} title="Taking money out" intro="Bought credits and what you win with them can go to your bank or out as USDC." steps={cashOut} />

      <section className="mx-auto max-w-[120rem] px-4 py-20 sm:px-6 lg:px-12 2xl:px-16">
        <SectionHead title="Questions" />
        <div className="mt-8">
          <Faq
            items={[
              { q: 'What’s the difference between bought and welcome credits?', a: 'Bought credits are paid for, and so is anything you win with them: you can withdraw them. Welcome credits are a free gift for trying challenges. They’re play money, can’t be withdrawn, and the two never mix in one challenge.' },
              { q: 'What is Veil?', a: 'A passkey wallet on the Stellar network. You create it with your device’s passkey, or a security key, and you don’t need a seed phrase or a browser extension. Stake-Sync and Veil are separate companies, and Veil’s own terms apply to your wallet.' },
              { q: 'Do I need to pay any fees to Stake-Sync?', a: 'Stake-Sync charges nothing to buy credits with Veil. Stellar’s network fee is a fraction of a cent, and Veil may show its own charges before you approve.' },
              {
                q: 'My payment didn’t show up',
                a: (
                  <>
                    Wait a minute, then tap Pay with Veil again if the confirmation is still pending: the payment is counted once. If it still hasn’t arrived, email{' '}
                    <a href="mailto:stakesync2@gmail.com" className="font-semibold text-cobalt underline">
                      stakesync2@gmail.com
                    </a>{' '}
                    with the payment’s transaction hash.
                  </>
                ),
              },
              { q: 'Which passkey or security key do I use?', a: 'The same one you used to create your Veil wallet. A passkey only works with the device or security key it was created on, so if you have more than one, use the one that made the wallet.' },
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
