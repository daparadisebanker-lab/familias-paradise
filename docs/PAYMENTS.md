# Payments and official receipts (SW-16, E17)

Status: researched 31 December 2026, not built. No library is installed and nothing has been sent to SUNAT.

## Decision to take (D-19)

Can Paradise issue its own official receipts? Peru has a route for it, «SEE - Del Contribuyente»: the school's own system writes the electronic receipt, signs it with a digital certificate and sends it to SUNAT, which answers with a proof of receipt (CDR). There is open-source code for each step.

Two parts, kept separate:

1. **The account:** what each family owes, what was paid, what is left. Ours, whoever issues the receipt.
2. **The receipt:** an issuer behind a port, like every vendor here (`ReceiptIssuer`: `fixture`, `provider`, `sunat`). The school can start with its current issuer and change later without touching the account.

## What we know

Read through search results, not on the pages themselves (blocked from the build machine). The school's accountant confirms each line before production.

| Point | Finding | Source |
|---|---|---|
| Tax on fees | Enrolment and monthly fees of a private school are not subject to IGV. The receipt says so (code 30) | DS 046-97-EF, Annex I; Informe 088-2016-SUNAT/5D0000. The code comes from the libraries' tax catalogue |
| Who is on it | Above S/ 700 a boleta needs the payer's name and document | SUNAT guidance on the boleta de venta |
| Deadline | Boletas reach SUNAT by the seventh calendar day after issue, in a daily summary | RS 000048-2026/SUNAT, art. 12. In force from 1 January 2027 (RS 000143-2026) |
| Certificate | SUNAT gives a free one, for 3 years, to taxpayers up to 300 UIT of yearly income; the programme runs to 31 December 2027. Above that, it is bought | cpe.sunat.gob.pe |
| What may be charged | Admission fee, enrolment and monthly fees only. Enrolment is not above one monthly fee; a monthly fee falls due when its month ends | Indecopi; Ley 26549 and DS 005-2021-MINEDU |
| Late payment | The school may not block classes, platforms, exams or report cards over a debt. Late interest has a legal cap set by the central bank (BCRP) | Indecopi |

**Not confirmed:** whether the school's income obliges it to use an authorised operator (OSE; one non-official source says above 300 UIT); whether SUNAT asks for an approval test first; deadlines for cancelling a receipt from 2027; how long receipts are kept.

## Open-source options

| Library | Licence | Fits our stack | For a school |
|---|---|---|---|
| Greenter (`greenter/lite` 5.5.0) | MIT | No: PHP, needs its own service | The reference the others copy; 6.0 is in beta |
| `@kembec/facturacion-electronica-sunat-sdk` 1.0.0-rc.9 | MIT | Yes: TypeScript, no dependencies, no network calls of its own | Boleta, credit note, daily summary, cancellation, no-IGV lines. New (October 2026), a release candidate |
| `@risinghq/sunat` 0.2.0 | MIT | Yes: TypeScript | Boleta, credit note, PDF with QR. No daily summary. Three versions, first in December 2026 |
| `@alonso804/sunat-sdk` 0.5.0 | MIT | Yes | Does not do boletas yet |
| XHandler (Project OpenUBL) | Apache 2.0 | No: Java | Mature, needs its own service |

**Recommendation:** Kembec's, version pinned, behind the port, with Greenter's output as the reference in tests. The claims above come from each project's documentation. Before it is installed: a signed boleta and credit note checked by a second tool, then accepted by SUNAT's test service. Neither has been done.

## Rules for the build

- Money in whole cents. A payment, a charge and a receipt are never edited or deleted: a mistake is corrected with a new entry, and a receipt with a credit note.
- Receipt numbers have no gaps and are given by the database at the moment of issue.
- A receipt is «official» on screen only after SUNAT's acceptance is stored. Until then: «en proceso».
- Sending is a recorded job that can repeat without issuing twice.
- An unpaid fee never closes a page, a report card or a class: accounts have no link to access.
- The certificate and SUNAT password live in the server's secrets, never in the database, logs or repository.
- Read by the person who pays and the office. Never teachers, tutors or students. No card data is stored.
- Late interest stays off until counsel gives the cap.

## Steps

1. **Account** on fictional data: yearly fee plan, charges, payments at Caja or bank, the family's page («Está al día» or what is due and when), the office's day.
2. **Receipt** with the fixture issuer, marked as a sample on every copy.
3. **SUNAT test service:** boleta, credit note, daily summary. Needs `e-beta.sunat.gob.pe` allowed on the machine that runs it.
4. **Parallel:** one month next to today's issuer, both compared line by line. Nothing official is issued by us.
5. **Production:** with the accountant's and counsel's written agreement, the certificate and D-19 decided.

Honest's receipts (D-15) use the same issuer. Its food sales may be taxed differently from school fees: for the accountant.

## Questions for the school

- Who issues the receipts today: SIEWEB or a company behind it? May we have one example with the data covered?
- Is the school's yearly income above 300 UIT, and is it on SUNAT's list of main taxpayers?
- How do families pay today: Caja, bank, Yape, card? How does the office learn of a bank payment?
- Does the same company (RUC) run the school and Honest?
