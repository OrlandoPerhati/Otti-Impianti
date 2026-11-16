# Store material draft — owner confirmation required

App name: Otti Impianti
Suggested category: Business / Affari
Audience: employees and management of Otti Impianti; no public self-registration.

Italian short description:
Rapporti di lavoro, cantieri e materiali per il team Otti Impianti.

Italian full description:
Otti Impianti è l'app di lavoro riservata al personale autorizzato dell'azienda.

Gli operai possono registrare le ore svolte in più cantieri o interventi nella stessa giornata, descrivere i lavori, annotare i materiali e allegare foto e ricevute.

L'amministrazione può consultare i rapporti, richiedere correzioni spiegandone il motivo, modificare i dati quando necessario e verificare i movimenti dei materiali in magazzino.

L'accesso richiede un account fornito dall'azienda. È necessaria una connessione Internet per sincronizzare i dati. Non inserire diagnosi mediche o documenti sanitari nei rapporti.

Release notes:
Prima versione mobile di Otti Impianti: rapporti di lavoro, cantieri, foto, materiali e revisione dei rapporti.

Reviewer notes draft (English):
This is an employee work-reporting app for a small electrical-installation business. Accounts are provisioned by authorized management. There are no in-app purchases or public registration. Use the supplied isolated reviewer accounts to test the worker and administrator workflows. Test site and inventory data are provided. [INSERT reviewer credentials in the store console ONLY, exact steps and account-deletion instructions.]

## Data declaration worksheet — not final store answers
Inspect the FINAL native build and provider settings before submitting.
- Name, email, optional phone: account administration and contact, linked to identity.
- User ID, role and employment level: access control and business functionality.
- Work hours, job-site assignments, report text and materials: company operations, linked to identity.
- Uploaded photos/receipts: user content, may contain personal information.
- Absence type includes sickness: assess health/sensitive-data disclosure even though diagnoses are not requested.
- Server access/audit logs and IP addresses: verify actual provider collection and retention.
- Notifications currently local; do not claim remote push-token collection unless added.
- No advertising or cross-app tracking identified in current app code. Recheck bundled SDKs.
- No GPS permission/use identified; job-site addresses are business data. Do not equate an address with live location tracking.
- Authentication/session and cached drafts are stored locally; include in privacy explanation.

For Google, consider every data type and whether service-provider processing qualifies as sharing under Google's definitions. Do not simply mark 'no data collected'. For Apple, classify linked data, purpose and tracking separately.

## Assets
Included: 1024px opaque app icon, Android adaptive foreground, favicon, 512px Play icon, 1024x500 Play feature graphic based on the existing brand.
Still needed: genuine screenshots from the signed app. Use synthetic data only. Confirm current dimensions/requirements shown by each store console. Verify final splash screen and notification appearance on devices.

## Unresolved owner fields
Developer/seller legal name, copyright holder/year, support URL, privacy URL, account-deletion URL, support email/address, distribution countries, age-rating questionnaire, applicable business verification details. Do not submit placeholders.
