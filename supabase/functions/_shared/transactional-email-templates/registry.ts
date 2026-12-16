/// <reference types="npm:@types/react@18.3.1" />
import * as React from 'npm:react@18.3.1'

export interface TemplateEntry {
  component: React.ComponentType<any>
  subject: string | ((data: Record<string, any>) => string)
  to?: string
  displayName?: string
  previewData?: Record<string, any>
}

import { template as sessionReminder } from './session-reminder.tsx'
import { template as sessionCancellation } from './session-cancellation.tsx'
import { template as bookingRequestNotification } from './booking-request-notification.tsx'
import { template as bookingConfirmation } from './booking-confirmation.tsx'
import { template as domainStatusAlert } from './domain-status-alert.tsx'
import { template as accountDeactivationWarning } from './account-deactivation-warning.tsx'
import { template as accountDeletedFinal } from './account-deleted-final.tsx'
import { template as agreementInvitation } from './agreement-invitation.tsx'
import { template as reviewAdminNotification } from './review-admin-notification.tsx'
import { template as reviewStatusUpdate } from './review-status-update.tsx'
import { template as bookingOwnerNotification } from './booking-owner-notification.tsx'
import { template as licenseRequestNotification } from './license-request-notification.tsx'
import { template as groupMessage } from './group-message.tsx'
import { template as bookingRequestReceived } from './booking-request-received.tsx'
import { template as bookingDeclined } from './booking-declined.tsx'
import { template as groupApplicationNotification } from './group-application-notification.tsx'

export const TEMPLATES: Record<string, TemplateEntry> = {
  'session-reminder': sessionReminder,
  'session-cancellation': sessionCancellation,
  'booking-request-notification': bookingRequestNotification,
  'booking-confirmation': bookingConfirmation,
  'domain-status-alert': domainStatusAlert,
  'account-deactivation-warning': accountDeactivationWarning,
  'account-deleted-final': accountDeletedFinal,
  'agreement-invitation': agreementInvitation,
  'review-admin-notification': reviewAdminNotification,
  'review-status-update': reviewStatusUpdate,
  'booking-owner-notification': bookingOwnerNotification,
  'license-request-notification': licenseRequestNotification,
  'group-message': groupMessage,
  'booking-request-received': bookingRequestReceived,
  'booking-declined': bookingDeclined,
  'group-application-notification': groupApplicationNotification,
}
