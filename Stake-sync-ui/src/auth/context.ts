import { createContext, useContext } from 'react'

export type WalletPath = 'connect' | 'local'

export interface Session {
  name: string
  username?: string
  email: string
  bio?: string
  /** Small data-URL avatar until uploads go to the API */
  avatar?: string
  onboarded: boolean
  walletPath?: WalletPath
  /** Organizations joined in this session through invite links */
  joinedOrgs?: string[]
  /** Organizations created in this session, until the organizations API exists */
  createdOrgs?: CreatedOrg[]
}

export interface CreatedOrg {
  slug: string
  name: string
  kind: string
  about: string
  logo?: string
}

export interface AuthValue {
  session: Session | null
  signIn: (email: string) => void
  signUp: (email: string) => void
  setProfile: (name: string, username: string) => void
  updateProfile: (changes: Partial<Pick<Session, 'name' | 'username' | 'bio' | 'avatar'>>) => void
  completeOnboarding: (walletPath: WalletPath) => void
  joinOrg: (slug: string) => void
  createOrg: (org: CreatedOrg) => void
  signOut: () => void
}

export const AuthContext = createContext<AuthValue | null>(null)

export function useAuth() {
  const v = useContext(AuthContext)
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>')
  return v
}
