import type { AdminRole } from '../data/admin'

/** Server and error logs include IP addresses, so only these roles see them (matches the API). */
export const LOG_ROLES: AdminRole[] = ['Super admin', 'Risk analyst']

/** Revenue and the treasury wallet (matches the API's view_finance permission). */
export const FINANCE_ROLES: AdminRole[] = ['Super admin', 'Risk analyst', 'Finance (view only)']

/** Restrict accounts and decide appeals (matches the API's restrict_accounts permission). */
export const RISK_ROLES: AdminRole[] = ['Super admin', 'Risk analyst']

/** Approve or decline members' requests for credits (matches the API's grant_credits permission). */
export const CREDIT_ROLES: AdminRole[] = ['Super admin', 'Support', 'Risk analyst']

/** Approve, pay or reject withdrawals and set the payout rate (matches the API's manage_payouts permission). */
export const PAYOUT_ROLES: AdminRole[] = ['Super admin']
