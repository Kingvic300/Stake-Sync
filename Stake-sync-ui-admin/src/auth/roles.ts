import type { AdminRole } from '../data/admin'

/** Server and error logs include IP addresses, so only these roles see them (matches the API). */
export const LOG_ROLES: AdminRole[] = ['Super admin', 'Risk analyst']

/** Revenue and the treasury wallet (matches the API's view_finance permission). */
export const FINANCE_ROLES: AdminRole[] = ['Super admin', 'Risk analyst', 'Finance (view only)']
export const DISPUTE_ROLES: AdminRole[] = ['Super admin', 'Moderator']
export const REVIEW_ROLES: AdminRole[] = ['Super admin', 'Moderator', 'Support']
export const RISK_ROLES: AdminRole[] = ['Super admin', 'Risk analyst']
export const REPORT_ROLES: AdminRole[] = ['Super admin', 'Moderator']
export const CHALLENGE_ROLES: AdminRole[] = ['Super admin', 'Moderator']
export const ORG_ROLES: AdminRole[] = ['Super admin', 'Support']
export const OUTAGE_ROLES: AdminRole[] = ['Super admin', 'Risk analyst']
export const SETTINGS_ROLES: AdminRole[] = ['Super admin']
