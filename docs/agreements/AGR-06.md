# AGR-06 — Information Agreement starter catalogue (Preview)

- Catalogue "Обрати шаблон" on Settings → Information agreements: informed consent, personal data notice, crisis safety plan, each in UA and PL. A button adds that document's own v1 draft or opens the saved one.
- Identity is `starterKey` + `documentLanguage` inside the version content JSON (`src/lib/agreementStarters`). The Ukrainian starter loaded earlier is recognised by the system flag; custom templates are never starters.
- Document language follows the snapshot through the editor, client draft, signing page, signed copy and PDF; page chrome, code email and client preferences are unchanged.
- Catalogue documents with unfilled `[[…]]` fields cannot get a client link; older documents are not guarded.
- Details saved in the system (`{{therapist.email|phone|address|registration}}`, `{{client.phone}}`) are filled into the client's draft when it is created (`src/lib/agreementPrefill.ts`); a missing detail becomes an editable field. Name, client email and signing date are filled when the client opens the document, as before.
- Safety plan: title locked in the client draft and not disclosed before verification (server helper).

Release: publishing is enough for the catalogue, the guard and the prefill. Deploying `agreement-access`, `agreement-accept`, `agreement-invitation-info` adds document-language dates and hides the safety-plan title before verification. No database change.

Limits: two tabs adding the same starter at once are reconciled after the fact; texts are samples without legal or clinical review; not checked in a browser or on a real account.
