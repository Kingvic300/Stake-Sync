import { useEffect, useRef, useState } from 'react'
import { io, type Socket } from 'socket.io-client'
import { useAuth } from '../auth/context'
import type { Person } from '../data/types'
import { api, BASE } from './api'

/**
 * Private messages between an organization's team (owners and admins) and one member. The team
 * shares one inbox per organization; members see each conversation as a chat with the organization.
 */

export interface OrgBadge {
  name: string
  slug: string
  hue: number
  avatarUrl: string | null
}

/** GET /orgs/:slug/messages and GET /me/messages */
export interface OrgThread {
  id: string
  org: OrgBadge
  member: Person | null
  last: { body: string; at: string; fromTeam: boolean }
  unread: boolean
}

export interface OrgMessage {
  id: string
  body: string
  at: string
  fromTeam: boolean
  mine: boolean
  author: Person | null
}

/** GET /messages/threads/:id */
export interface ThreadPage {
  thread: OrgThread
  side: 'team' | 'member'
  /** False once the member has left the organization: nobody can write any more. */
  open: boolean
  messages: OrgMessage[]
  more: boolean
}

/** The live event for a new message, sent to the member and everyone on the team. */
export interface OrgMessageEvent {
  threadId: string
  org: string
  message: OrgMessage
}

/** An organization drawn like a person, for Avatar. */
export const orgPerson = (o: OrgBadge): Person => ({ name: o.name, handle: o.slug, hue: o.hue, avatarUrl: o.avatarUrl })

/** One live connection shared by every listener on the page, closed when the last one goes. */
let shared: { token: string; socket: Socket; listeners: Set<(e: OrgMessageEvent) => void> } | null = null

function listen(token: string, fn: (e: OrgMessageEvent) => void) {
  if (shared && shared.token !== token) {
    shared.socket.disconnect()
    shared = null
  }
  if (!shared) {
    let socket: Socket
    try {
      socket = io(`${new URL(BASE).origin}/live`, { auth: { token }, transports: ['websocket'] })
    } catch {
      return () => {}
    }
    const listeners = new Set<(e: OrgMessageEvent) => void>()
    socket.on('org_message', (e: OrgMessageEvent) => listeners.forEach((l) => l(e)))
    shared = { token, socket, listeners }
  }
  const mine = shared
  mine.listeners.add(fn)
  return () => {
    mine.listeners.delete(fn)
    if (!mine.listeners.size) {
      mine.socket.disconnect()
      if (shared === mine) shared = null
    }
  }
}

/** Calls back for every new organization message the signed-in person can see, as it's sent. */
export function useOrgMessageEvents(onMessage: (e: OrgMessageEvent) => void) {
  const { session } = useAuth()
  const token = session?.accessToken
  const cb = useRef(onMessage)
  useEffect(() => {
    cb.current = onMessage
  })
  useEffect(() => {
    if (!token || !BASE) return
    return listen(token, (e) => cb.current(e))
  }, [token])
}

/** How many conversations are waiting on you, kept current while the app is open. */
export function useUnreadMessages(enabled = true) {
  const { live } = useAuth()
  const [unread, setUnread] = useState(0)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!live || !enabled) return
    let alive = true
    const load = () =>
      api<{ unread: number }>('/me/messages/unread')
        .then((r) => alive && setUnread(r.unread))
        .catch(() => {
          // Keep the last count.
        })
    void load()
    const t = window.setInterval(load, 60_000)
    return () => {
      alive = false
      window.clearInterval(t)
    }
  }, [live, enabled, tick])
  useOrgMessageEvents((e) => {
    if (!e.message.mine) setTick((n) => n + 1)
  })
  return unread
}

/** "2:14 PM" today, "Mon" this week, "Nov 3" before that. */
export function shortWhen(iso: string) {
  const d = new Date(iso)
  const now = new Date()
  if (d.toDateString() === now.toDateString()) return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  if (now.getTime() - d.getTime() < 6 * 86_400_000) return d.toLocaleDateString('en-US', { weekday: 'short' })
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}
