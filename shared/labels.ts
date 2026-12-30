// Dutch display labels for values stored in the database. The stored values stay
// English; the back office shows these labels instead.

type Labels = Record<string, string>

export const gigStatusLabels: Labels = {
  lead: 'Lead',
  booked: 'Geboekt',
  declined: 'Afgewezen',
  cancelled: 'Geannuleerd',
}

export const invoiceStatusLabels: Labels = {
  draft: 'Concept',
  finalized: 'Definitief',
  void: 'Vervallen',
}

export const paymentStatusLabels: Labels = {
  unpaid: 'Onbetaald',
  pending: 'In afwachting',
  paid: 'Betaald',
  failed: 'Mislukt',
  succeeded: 'Geslaagd',
  cancelled: 'Geannuleerd',
  expired: 'Verlopen',
}

export const roleLabels: Labels = {
  owner: 'Eigenaar',
  manager: 'Manager',
  dj: 'DJ',
  content_editor: 'Contentredacteur',
}

export const clientTypeLabels: Labels = {
  person: 'Particulier',
  company: 'Bedrijf',
}

export const portalLinkStateLabels: Labels = {
  active: 'Actief',
  expired: 'Verlopen',
  revoked: 'Ingetrokken',
}

export const submissionStatusLabels: Labels = {
  not_started: 'Nog niet begonnen',
  draft: 'Concept',
  submitted: 'Ingediend',
}

export const musicWishCategoryLabels: Labels = {
  must_play: 'Moet gedraaid worden',
  nice_to_have: 'Leuk om te draaien',
  do_not_play: 'Niet draaien',
  special_moment: 'Speciaal moment',
}

export const calendarSyncStatusLabels: Labels = {
  pending: 'In wachtrij',
  syncing: 'Bezig met synchroniseren',
  synced: 'Gesynchroniseerd',
  failed: 'Mislukt',
  skipped: 'Overgeslagen',
}

export const emailJobStatusLabels: Labels = {
  pending: 'In wachtrij',
  processing: 'Bezig',
  sent: 'Verzonden',
  failed: 'Mislukt',
  cancelled: 'Geannuleerd',
  suppressed: 'Uitgeschakeld',
}

export const renderStatusLabels: Labels = {
  queued: 'In wachtrij',
  rendering: 'Renderen',
  completed: 'Klaar',
  failed: 'Mislukt',
  cancelled: 'Geannuleerd',
}

// Email templates are seeded with English names; show them by key instead.
export const emailTemplateLabels: Labels = {
  lead_acknowledgement: 'Bevestiging aanvraag',
  booking_accepted: 'Boeking bevestigd',
  booking_confirmed: 'Boekingsbevestiging met voorwaarden',
  client_portal_invitation: 'Uitnodiging klantportaal',
  portal_reminder: 'Herinnering portaal',
  quote_sent: 'Offerte verstuurd',
  invoice_sent: 'Factuur verstuurd',
  payment_reminder: 'Betaalherinnering',
  overdue_reminder: 'Herinnering verlopen factuur',
  payment_received: 'Betaling ontvangen',
  pre_gig_reminder: 'Herinnering voor de gig',
  thank_you: 'Bedankje',
  review_request: 'Verzoek om review',
  custom_message: 'Eigen bericht',
}

export const activityActionLabels: Labels = {
  created: 'Aangemaakt',
  updated: 'Bijgewerkt',
  status_changed: 'Status gewijzigd',
  offline_note_added: 'Notitie toegevoegd (offline)',
  assignment_changed: 'DJ-toewijzing gewijzigd',
  duplicated: 'Gedupliceerd',
  archived: 'Gearchiveerd',
  deleted: 'Verwijderd',
  invoice_created: 'Factuur aangemaakt',
  invoice_draft_updated: 'Conceptfactuur bijgewerkt',
  invoice_finalized: 'Factuur definitief gemaakt',
  invoice_voided: 'Factuur vervallen verklaard',
  payment_received: 'Betaling ontvangen',
  payment_failed: 'Betaling mislukt',
  payment_expired: 'Betaling verlopen',
  payment_pending: 'Betaling in afwachting',
  payment_amount_mismatch: 'Betaald bedrag wijkt af',
  portal_accessed: 'Portaal geopend',
  portal_link_created: 'Portaallink aangemaakt',
  portal_link_revoked: 'Portaallink ingetrokken',
  portal_invitation_resent: 'Portaaluitnodiging opnieuw verstuurd',
  portal_submission_completed: 'Portaalformulier ingediend',
  lead_contacted: 'Gereageerd op aanvraag',
  settled_externally: 'Buiten NightLight afgerekend',
  external_settlement_undone: 'Afgerekend ongedaan gemaakt',
  quote_created: 'Offerte aangemaakt',
  quote_sent: 'Offerte verstuurd',
  quote_accepted: 'Offerte geaccepteerd',
  booking_confirmed: 'Boeking automatisch bevestigd',
  quote_declined: 'Offerte afgewezen',
  quote_voided: 'Offerte laten vervallen',
  questionnaire_version_created: 'Nieuwe vragenlijstversie',
  booking_form_enabled: 'Boekingsformulier ingeschakeld',
  booking_form_disabled: 'Boekingsformulier uitgeschakeld',
  booking_form_template_applied: 'Boekingsformulier template toegepast',
  booking_form_updated: 'Boekingsformulier aangepast',
  reservation_paid: 'Reservering betaald',
  reservation_payment_failed: 'Betaling reservering mislukt',
  reservation_payment_pending: 'Betaling reservering wordt verwerkt',
  terms_draft_saved: 'Voorwaarden concept opgeslagen',
  terms_published: 'Voorwaarden gepubliceerd',
  website_inquiry: 'Aanvraag via website',
  email_sent_manually: 'E-mail handmatig verstuurd',
  user_created: 'Gebruiker aangemaakt',
  user_updated: 'Gebruiker bijgewerkt',
  user_disabled: 'Gebruiker uitgeschakeld',
  password_changed: 'Wachtwoord gewijzigd',
  password_reset: 'Wachtwoord opnieuw ingesteld',
}

// Falls back to the raw value with underscores as spaces, so a value added later
// still reads sensibly until it gets a label.
export function labelFor(labels: Labels, value: string | null | undefined) {
  if (!value) return ''
  return labels[value] ?? value.replaceAll('_', ' ')
}
