import { ServerLog } from './ServerLog'

/** Security › Events: the server log, showing only security events. */
export function Security() {
  return <ServerLog only="security" />
}
