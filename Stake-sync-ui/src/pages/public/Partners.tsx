import { KeyRound, ShieldCheck, Wallet } from 'lucide-react'
import { useRef } from 'react'
import { CtaBand, SectionHead } from '../../components/marketing'
import { useReveal } from '../../lib/useReveal'

const SUPPORT_EMAIL = 'stakesync2@gmail.com'

const veilPoints = [
  { icon: KeyRound, title: 'A passkey is the wallet', text: 'No seed phrase and no password. Your device’s passkey secures a wallet on Stellar, and it approves every payment.' },
  { icon: Wallet, title: 'Pay from your own wallet', text: 'Buy credits in USDC straight from your Veil wallet. Stake-Sync gets the payment on Stellar and confirms it before adding credits.' },
  { icon: ShieldCheck, title: 'Nothing held for us', text: 'Veil never holds Stake-Sync’s money, and Stake-Sync never holds a key to your wallet.' },
]

export function Partners() {
  const root = useRef<HTMLDivElement>(null)
  useReveal(root)

  return (
    <div ref={root}>
      <section className="mx-auto max-w-[120rem] px-4 pt-14 pb-12 sm:px-6 md:pt-24 lg:px-12 2xl:px-16">
        <p className="text-sm font-semibold uppercase tracking-wider text-cobalt">Partners</p>
        <h1 className="mt-3 max-w-[22ch] text-4xl font-bold sm:text-5xl">The people we build with</h1>
        <p className="mt-4 max-w-2xl text-lg text-slate">Partners make it easy to add money and keep your stakes safe. Each one is listed here once they’re live with us.</p>
      </section>

      <section className="mx-auto max-w-[120rem] px-4 pb-20 sm:px-6 lg:px-12 2xl:px-16">
        <article className="rounded-[32px] bg-surface p-6 ring-1 ring-line sm:p-10">
          <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">Veil</h2>
              <p className="mt-1 text-slate">Wallet and payments · Stellar · Pilot</p>
            </div>
            <span className="inline-flex w-fit items-center rounded-full bg-cobalt-soft px-3 py-1 text-sm font-semibold text-cobalt">Adds money to Stake-Sync</span>
          </div>
          <p className="mt-5 max-w-3xl text-lg text-slate">
            Veil is a passkey wallet for Stellar. With Veil, you can add money to Stake-Sync without installing a browser extension or writing down a seed phrase.
          </p>
          <div className="mt-8 grid gap-5 md:grid-cols-3">
            {veilPoints.map(({ icon: Icon, title, text }) => (
              <div key={title} className="rounded-2xl bg-ground p-5">
                <Icon size={22} className="text-cobalt" aria-hidden />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-[15px] text-slate">{text}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 text-sm text-slate">Veil is in pilot, so the experience may change. Each payment is confirmed by you with your passkey.</p>
        </article>
      </section>

      <section className="mx-auto max-w-[120rem] px-4 pb-20 sm:px-6 lg:px-12 2xl:px-16">
        <SectionHead title="Want to partner with us?" intro={<>Wallets, payment providers, and organisations are welcome. Write to <a className="font-semibold text-cobalt hover:underline" href={`mailto:${SUPPORT_EMAIL}?subject=Stake-Sync%20partnership`}>{SUPPORT_EMAIL}</a>.</>} />
      </section>

      <CtaBand title="Add money with Veil" body="Create your account, then buy credits from your Veil wallet." />
    </div>
  )
}
