import { Link } from 'react-router'
import { LegalPage, type LegalSection } from '../../components/LegalPage'

// Drafts written for Stake-Sync's product model. They must be reviewed by counsel before launch.

const terms: LegalSection[] = [
  {
    id: 'about',
    title: 'About these terms',
    body: (
      <>
        <p>
          These Terms and Conditions (“Terms”) are an agreement between you and Stake-Sync (“Stake-Sync”, “we”, “us”). They
          cover your use of the Stake-Sync website, apps and related services (the “Service”).
        </p>
        <p>
          By creating an account or using the Service you agree to these Terms and to our{' '}
          <Link to="/privacy">Privacy Policy</Link>. If you don’t agree, don’t use the Service.
        </p>
      </>
    ),
  },
  {
    id: 'eligibility',
    title: 'Who can use Stake-Sync',
    body: (
      <>
        <p>You can use the Service if you:</p>
        <ul>
          <li>are at least 18 years old, or the age of majority where you live if that is higher;</li>
          <li>can form a binding contract under the laws that apply to you;</li>
          <li>are not barred from using services like this one, including under sanctions laws; and</li>
          <li>live somewhere staked challenges are permitted. Some features may be unavailable in some countries.</li>
        </ul>
        <p>Organizations may let their members use no-stake challenges under the organization’s own terms.</p>
      </>
    ),
  },
  {
    id: 'accounts',
    title: 'Your account',
    body: (
      <>
        <p>
          Keep your login details secure and tell us straight away if you think someone else has accessed your account.
          You are responsible for activity on your account.
        </p>
        <p>
          You may hold <strong>one</strong> Stake-Sync account. Each GitHub, LeetCode, Codeforces, WakaTime or other connected account,
          and each wallet, can be linked to only one Stake-Sync account. Creating extra accounts to join a challenge more
          than once or to collect extra rewards is not allowed.
        </p>
        <p>
          Some challenges require stronger verification, such as a verified phone number or an identity check by one of
          our partners. If you can’t complete it, you may not be able to join those challenges.
        </p>
      </>
    ),
  },
  {
    id: 'challenges',
    title: 'Challenges and their rules',
    body: (
      <>
        <p>
          Each challenge shows its full rules before you join: the requirement, dates, stake, strikes, penalties, freezes,
          how it’s verified, how rewards are split, how disputes work and who can join.
        </p>
        <p>
          You must accept a challenge’s rules before you join it. Those rules form part of your agreement with us for that
          challenge. Once participants have committed, the creator can’t materially change the rules unless the
          participants consent in the way the Service provides.
        </p>
        <p>
          Challenge creators, including organizations, are responsible for describing their challenges accurately. They can
          only choose penalty structures we have approved.
        </p>
      </>
    ),
  },
  {
    id: 'stakes',
    title: 'Credits and stakes',
    body: (
      <>
        <p>
          Stake-Sync runs on credits. One credit is worth one US dollar. There are two kinds, and they never mix in a
          challenge:
        </p>
        <ul>
          <li>
            <strong>Bought credits</strong> are paid for, in naira or USDC. They, and anything you win in a bought-credit
            challenge, can be withdrawn.
          </li>
          <li>
            <strong>Welcome credits</strong> are a free gift for trying challenges. They are play money: they can’t be
            withdrawn, sold or transferred, and winnings from welcome-credit challenges stay welcome credits.
          </li>
        </ul>
        <p>
          A stake is commitment collateral, in credits, that you choose to put into a challenge. When you join, your stake
          is taken from your credits and locked to that challenge.
        </p>
        <ul>
          <li>A locked stake is paid out only according to the rules that applied when the challenge began.</li>
          <li>Your stake is returned if you complete the challenge, less any penalties the rules allow.</li>
          <li>If a challenge is cancelled before it starts, every stake and joining fee is returned in full.</li>
          <li>A stake is not a deposit, investment, savings product or wager on an outcome you don’t control.</li>
        </ul>
      </>
    ),
  },
  {
    id: 'verification',
    title: 'Verification',
    body: (
      <>
        <p>
          We check your progress using the services you connect, such as GitHub, LeetCode, Codeforces, WakaTime and Solana. Each challenge
          states what counts and what doesn’t.
        </p>
        <p>
          <strong>A technical failure is never treated as your failure.</strong> If a verification provider is unavailable,
          the result is recorded as “provider down” and does not count against you. We retry, and if the provider never
          recovers, the result is settled through a dispute.
        </p>
        <p>
          You must not fake, copy, automate or otherwise manipulate the activity used to verify a challenge. See{' '}
          <a href="#conduct">Prohibited conduct</a>.
        </p>
      </>
    ),
  },
  {
    id: 'strikes',
    title: 'Strikes, penalties and forfeits',
    body: (
      <>
        <p>
          Most challenges give you free strikes. A missed requirement uses a strike and costs nothing. Only after your free
          strikes are used can a penalty apply, and only as the challenge rules state.
        </p>
        <p>
          Amounts lost under a challenge’s rules are “forfeited”. Where the law allows, forfeits may be shared among the
          participants who complete the challenge. Where it doesn’t, forfeits are handled as the challenge rules describe.
        </p>
        <p>
          Some challenges allow one emergency freeze, which pauses your requirements for a set number of days. A freeze
          can’t be used after a requirement has already been missed. In credit challenges a freeze costs a small fee, shown
          before you confirm (see Fees).
        </p>
      </>
    ),
  },
  {
    id: 'rewards',
    title: 'Rewards and claims',
    body: (
      <>
        <p>
          Rewards may come from sponsors, organizations, Stake-Sync or, where permitted, forfeited stakes. Any reward
          estimate shown before a challenge ends is only an estimate; the final amount is set when the challenge settles.
        </p>
        <p>
          When a challenge settles, your stake (less any penalty) and your reward are added to your credits
          automatically, in the same kind of credits the challenge used. You are responsible for any taxes that apply to
          rewards you receive.
        </p>
      </>
    ),
  },
  {
    id: 'disputes',
    title: 'Disputes about results',
    body: (
      <>
        <p>
          If you think a verification result is wrong, you can open a dispute from the Disputes page within 48 hours of the
          result. Money affected by a disputed result stays locked until the dispute is resolved.
        </p>
        <p>
          A moderator reviews the verification data and the provider’s information, and may ask you for more evidence. They
          will either approve the result as complete or confirm the failure. Moderators can’t move stakes; they only record
          the outcome, and the challenge then settles under its rules.
        </p>
      </>
    ),
  },
  {
    id: 'payments',
    title: 'Buying credits and withdrawing',
    body: (
      <>
        <p>
          Veil is the only way to buy credits. Prices are shown before you pay.
        </p>
        <ul>
          <li>
            <strong>Veil,</strong> a passkey wallet for the Stellar network, provided by its own company. You pay in USDC
            from your Veil wallet, and you approve each payment with your passkey in Veil. One USDC buys one credit. Veil’s
            own terms and privacy policy apply to your wallet and to Veil’s part of each payment. We don’t hold your keys,
            and Veil doesn’t hold our money.
          </li>
          <li>
            We check each payment on the Stellar network before we add credits. A payment is credited once. If a payment
            reaches us without a matching purchase, or in another coin, we may not be able to credit it, and we may not be
            able to recover it.
          </li>
        </ul>
        <p>
          You can withdraw bought credits to a Nigerian bank account in naira, or as USDC to a Stellar address you choose.
          New payout details wait a short period before money can go to them. Each withdrawal is checked and sent within 2–3
          working days, and you can cancel a request until it is approved. Where you withdraw in a different currency from
          the one you paid in, we convert at the rate shown before you confirm. A withdrawal fee (shown before you confirm,
          currently 1.5% with a minimum of 0.50 credits) is taken from the amount withdrawn. If a withdrawal is rejected,
          cancelled or returned by your bank, the full amount, fee included, goes back to your balance.
        </p>
        <p>
          Credits bought with Veil can be withdrawn straight away. You can stake them straight away too. If a payment is charged back, reversed or refunded,
          we remove the credits it bought (your balance can go below zero), cancel open withdrawals and pause the account
          while we review it. You can appeal from the app. Naira buying and naira withdrawals may pause while we update the
          exchange rate.
        </p>
        <p>
          Buying, selling or withdrawing USDC on an exchange is between you and that exchange; its terms, fees and identity
          checks apply. Stellar transactions are final once sent.
        </p>
      </>
    ),
  },
  {
    id: 'fees',
    title: 'Fees',
    body: (
      <>
        <p>Stake-Sync charges these fees on challenges with stakes. Each challenge’s rules show the fees that apply to it before you join:</p>
        <ul>
          <li>
            <strong>Joining fee:</strong> 2% on top of your stake. A 20-credit stake costs 20.40 credits. It’s refunded
            in full if the challenge is cancelled.
          </li>
          <li>
            <strong>Share of forfeits:</strong> of the stakes and penalties forfeited by people who miss days, Stake-Sync keeps
            60% and everyone who finishes shares the other 40% equally. If nobody finishes, the forfeits go to Stake-Sync.
          </li>
          <li>
            <strong>Organization sponsor pools:</strong> organizations pay 5% on top of what they put in a challenge’s
            pool. A 1,000-credit pool costs 1,050 credits. The fee is refunded in full if the challenge is cancelled.
          </li>
          <li>
            <strong>Early-leave fee:</strong> if you leave a group credit challenge after it has started, your stake is forfeited
            and Stake-Sync keeps 5% of it before the rest is shared as a forfeit. It costs you nothing beyond your stake.
            1-on-1 challenges don’t have it.
          </li>
          <li>
            <strong>Freeze fee:</strong> using your emergency freeze in a credit challenge costs 1% of your stake, taken from
            your credits when you freeze.
          </li>
          <li>
            <strong>Withdrawal fee:</strong> 1.5% of the credits you withdraw, at least 0.50 credits (see “Buying credits and
            withdrawing”).
          </li>
        </ul>
        <p>
          We never take a fee from your own stake when you finish (only the penalties in the challenge rules apply), and
          sponsor prize money always goes in full to the people who finish. Because part of our revenue comes from forfeits,
          we earn more when people don’t finish; that’s why the rules, the strike limits and every result are fixed and
          checkable before and after you join. Fees for a challenge never change once it has started. Any fees your exchange
          charges to buy, sell or withdraw USDC are separate (see “Buying credits and withdrawing”).
        </p>
      </>
    ),
  },
  {
    id: 'conduct',
    title: 'Prohibited conduct',
    body: (
      <>
        <p>You must not:</p>
        <ul>
          <li>create or use more than one account, or join a challenge through someone else’s account;</li>
          <li>submit fake, copied, automated or meaningless activity, such as empty commits, to pass verification;</li>
          <li>coordinate with others to farm rewards or manipulate leaderboards;</li>
          <li>use the Service for money laundering, fraud or anything unlawful;</li>
          <li>harass, threaten or spam other people in chats; or</li>
          <li>interfere with the Service, its security or the Stake-Sync program.</li>
        </ul>
        <p>
          If we reasonably believe you have broken these rules, we may remove you from challenges, flag results for review,
          or suspend your account. Any effect on your funds is decided through the dispute and settlement process and the
          challenge rules.
        </p>
        <p>
          Some words aren’t allowed in chats, organization messages or announcements; a message containing one isn’t posted and you’re asked to rephrase it. You can
          report a chat message or a member. When you report a message, our moderators see the whole conversation it was
          part of, as it was at that moment. The person you report isn’t told who reported them.
        </p>
      </>
    ),
  },
  {
    id: 'organizations',
    title: 'Organizations',
    body: (
      <p>
        Organizations that run challenges or sponsor rewards agree to these Terms and to any separate organization agreement.
        Organizations are responsible for their challenges, announcements and how they moderate their communities. Sponsor
        pools are paid in bought credits when the challenge is published. They are shared equally by everyone who
        finishes, returned to the sponsor if nobody finishes, and returned with the organization fee if the challenge is
        cancelled.
      </p>
    ),
  },
  {
    id: 'risks',
    title: 'Risks you should understand',
    body: (
      <ul>
        <li>
          <strong>Credits are not money in a bank.</strong> They are not a deposit, not legal tender and not covered by
          deposit insurance. Only bought credits can be withdrawn.
        </li>
        <li>
          <strong>Credits are priced in US dollars.</strong> Their value in naira rises and falls with the exchange rate,
          so the naira amount you withdraw may differ from what you paid.
        </li>
        <li>
          <strong>USDC is issued by Circle, a private company,</strong> and is meant to be backed one-to-one by US dollars.
          It is not legal tender, its price has briefly fallen below one dollar before, and Circle can freeze USDC held at an
          address when required by law. Stellar transactions are irreversible.
        </li>
        <li>Verification providers may change or remove the data we rely on.</li>
        <li>Laws about digital assets and online challenges are changing and may affect which features are available to you.</li>
      </ul>
    ),
  },
  {
    id: 'ending',
    title: 'Ending your account',
    body: (
      <p>
        You can close your account at any time once you have no active challenges and nothing waiting to be claimed. We may
        suspend or close accounts that break these Terms. Closing an account doesn’t affect challenges that have already
        settled.
      </p>
    ),
  },
  {
    id: 'liability',
    title: 'Disclaimers and liability',
    body: (
      <>
        <p>
          The Service is provided “as is”. To the extent the law allows, we don’t guarantee that it will always be available
          or error-free.
        </p>
        <p>
          To the extent the law allows, we aren’t liable for indirect or consequential losses, or for losses caused by
          third-party services, blockchain networks or your own wallet. Nothing in these Terms limits liability that can’t
          be limited by law, including for fraud.
        </p>
      </>
    ),
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: (
      <p>
        We may update these Terms. If a change materially affects you, we’ll tell you in advance. Changes never alter the
        rules of a challenge you have already joined.
      </p>
    ),
  },
  {
    id: 'law',
    title: 'Governing law',
    body: (
      <p>
        These Terms are governed by the laws of <strong>[jurisdiction to be confirmed]</strong>. Courts in that jurisdiction
        have jurisdiction over disputes about these Terms, unless the law where you live gives you the right to bring
        proceedings there.
      </p>
    ),
  },
  {
    id: 'contact',
    title: 'Contact',
    body: (
      <p>
        Questions about these Terms: <a href="mailto:stakesync2@gmail.com">stakesync2@gmail.com</a>.
      </p>
    ),
  },
]

const privacy: LegalSection[] = [
  {
    id: 'scope',
    title: 'What this policy covers',
    body: (
      <p>
        This Privacy Policy explains what personal data Stake-Sync collects when you use our website and apps, why we
        collect it, who we share it with and the choices you have. It applies alongside our{' '}
        <Link to="/terms">Terms and Conditions</Link>.
      </p>
    ),
  },
  {
    id: 'collect',
    title: 'Information we collect',
    body: (
      <>
        <p>
          <strong>Information you give us:</strong> your name, username, email address, password (stored only as a secure
          hash), profile details, interests, messages you post in challenge chats, and evidence you submit in disputes.
        </p>
        <p>
          <strong>Connected accounts:</strong> when you connect GitHub, LeetCode, Codeforces, WakaTime or another provider, we receive
          read-only access to the activity needed for verification, such as commits, accepted submissions or workout
          summaries. We never post to these accounts.
        </p>
        <p>
          <strong>Payment information:</strong> your credit purchases and withdrawals, the bank account or Stellar address
          you withdraw to. When you pay with Veil, we receive the Stellar address of your Veil wallet, the amount and the
          transaction hash, which we check on the Stellar network. Veil handles your passkey and wallet under its own
          privacy policy; we never see your passkey, and we never ask for a wallet’s recovery phrase or private keys.
        </p>
        <p>
          <strong>Usage and device information:</strong> pages and features you use, approximate location from your IP
          address, device and browser type, and diagnostic logs.
        </p>
      </>
    ),
  },
  {
    id: 'use',
    title: 'How we use it',
    body: (
      <ul>
        <li>to run your account and the challenges you join;</li>
        <li>to verify your progress and calculate strikes, penalties and rewards;</li>
        <li>to process payments, claims and withdrawals with our partners;</li>
        <li>to detect and prevent fraud, multiple accounts and reward farming;</li>
        <li>to resolve disputes and moderate communities;</li>
        <li>to send notifications you’ve chosen, such as deadline reminders; and</li>
        <li>to improve the Service and keep it secure.</li>
      </ul>
    ),
  },
  {
    id: 'basis',
    title: 'Our legal bases',
    body: (
      <p>
        Where data protection laws such as the Nigeria Data Protection Act or the GDPR apply, we rely on: performing our
        contract with you; our legitimate interests in running a fair and secure service; complying with legal obligations,
        such as anti-money-laundering checks; and your consent, for things like optional emails, which you can withdraw at
        any time.
      </p>
    ),
  },
  {
    id: 'public',
    title: 'What other people can see',
    body: (
      <>
        <p>
          Your username, avatar, commitment score and achievements are visible on your profile. Other participants in a
          challenge can see your progress on its leaderboard and your messages in its chat. Stake-Sync moderators can read
          challenge chats to keep them safe, handle reports and enforce these terms. You can make your profile
          private, hide active challenges, hide amounts staked and appear anonymously on leaderboards in your settings.
        </p>
        <p>
          <strong>Blockchain data is public and permanent.</strong> If you buy credits or withdraw with USDC, that
          transfer is recorded on the Stellar network, where anyone can see it and nobody, including us, can delete it.
        </p>
      </>
    ),
  },
  {
    id: 'share',
    title: 'Who we share it with',
    body: (
      <>
        <ul>
          <li>
            <strong>Verification providers</strong> you connect, to the extent needed to read your activity.
          </li>
          <li>
            <strong>Organizations</strong> whose challenges you join, which can see your progress in those challenges and
            export results.
          </li>
          <li>
            <strong>Service providers</strong> that host our systems, process payments (Veil), send email and help us detect fraud, under contracts
            that limit how they use your data.
          </li>
          <li>
            <strong>Authorities</strong>, when the law requires it or to protect people from harm.
          </li>
        </ul>
        <p>We don’t sell your personal data.</p>
      </>
    ),
  },
  {
    id: 'retention',
    title: 'How long we keep it',
    body: (
      <p>
        We keep your data while your account is open. After you close it, we delete or anonymize it within a reasonable
        period, except where we must keep records longer for legal, tax, anti-fraud or dispute reasons. USDC transfers
        recorded on the Stellar network can’t be deleted.
      </p>
    ),
  },
  {
    id: 'rights',
    title: 'Your rights and choices',
    body: (
      <>
        <p>Depending on where you live, you may have the right to:</p>
        <ul>
          <li>access the personal data we hold about you;</li>
          <li>correct inaccurate data;</li>
          <li>delete your data, subject to legal limits;</li>
          <li>object to or restrict some processing;</li>
          <li>receive your data in a portable format; and</li>
          <li>withdraw consent and complain to your data protection authority.</li>
        </ul>
        <p>
          You can disconnect a provider at any time in your profile. To exercise these rights, email{' '}
          <a href="mailto:stakesync2@gmail.com">stakesync2@gmail.com</a>.
        </p>
      </>
    ),
  },
  {
    id: 'security',
    title: 'Security',
    body: (
      <p>
        We encrypt sensitive data, protect access tokens for connected accounts, validate webhook signatures and monitor for
        abuse. No system is perfectly secure, so please use a strong password and turn on every protection your account offers.
      </p>
    ),
  },
  {
    id: 'storage',
    title: 'Cookies and local storage',
    body: (
      <p>
        We use essential cookies and browser storage to keep you logged in and remember your preferences. If we add
        analytics or marketing cookies, we will ask first where the law requires it.
      </p>
    ),
  },
  {
    id: 'transfers',
    title: 'International transfers',
    body: (
      <p>
        Our providers may process data outside your country. When they do, we use safeguards required by applicable law,
        such as contractual protections.
      </p>
    ),
  },
  {
    id: 'children',
    title: 'Children',
    body: <p>Stake-Sync is not for anyone under 18, and we don’t knowingly collect their data.</p>,
  },
  {
    id: 'updates',
    title: 'Changes to this policy',
    body: <p>We’ll update this page when our practices change and tell you directly about significant changes.</p>,
  },
  {
    id: 'privacy-contact',
    title: 'Contact',
    body: (
      <p>
        Privacy questions or requests: <a href="mailto:stakesync2@gmail.com">stakesync2@gmail.com</a>.
      </p>
    ),
  },
]

export function Terms() {
  return (
    <LegalPage
      doc="terms"
      title="Terms and Conditions"
      sections={terms}
      summary="What you agree to when you use Stake-Sync: how credits, stakes, verification, rewards and disputes work, and what we each promise."
      highlights={[
        { title: 'Stakes are locked to rules', body: 'Your stake is in credits and paid out only by the rules you accepted before joining.' },
        { title: 'Outages never count', body: 'If a provider is down, that day can’t count against you.' },
        { title: 'Bought credits are yours', body: 'Bought credits and what you win with them can be withdrawn. Welcome credits are play money.' },
        { title: 'One person, one account', body: 'Extra accounts to win more are not allowed and get closed.' },
      ]}
    />
  )
}

export function Privacy() {
  return (
    <LegalPage
      doc="privacy"
      title="Privacy Policy"
      sections={privacy}
      summary="What we collect, why we need it, who we share it with and the choices you have."
      highlights={[
        { title: 'Only what verification needs', body: 'We read just the activity that proves your challenges. We never post to your accounts.' },
        { title: 'Your passkey stays with you', body: 'Veil handles your wallet and passkey. We never ask for a wallet’s private keys.' },
        { title: 'We don’t sell your data', body: 'Not to advertisers, not to anyone.' },
        { title: 'You control what’s public', body: 'Make your profile private, hide amounts or appear anonymously on leaderboards.' },
      ]}
    />
  )
}
